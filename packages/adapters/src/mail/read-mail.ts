import { check, mailResultSchema } from '@drop-tracker/domain'
import type { MailResult } from '@drop-tracker/domain'
import { checkSender } from './gate.js'
import { readMessage } from './message.js'
import type { Message } from './message.js'
import { announcementsIn, personalReason, subjectIsNews } from './phrases.js'
import type { MailReader } from './reader.js'
import type { MailSource, MailSummary } from './source.js'

export type MailOutcome =
  /** Not from a retailer we know, or not proven to be. It was not opened. */
  | { outcome: 'ignored'; reason: string }
  /** From a retailer, and we could not read it. Someone should look. */
  | { outcome: 'unreadable'; retailer: string; reason: string }
  | { outcome: 'read'; retailer: string; result: MailResult }

/** What one message of a known retailer announces, which may be nothing. Warnings never contain its text. */
export function readAnnouncements(message: Message, reader: MailReader, arrived: Date, now: Date) {
  const marked = reader.personalReason?.(message)
  const personal = marked ?? personalReason(message)
  const { retailer, addresses, parserVersion } = reader
  const items = personal === undefined ? announcementsIn(message, { retailer, addresses, arrived }) : []
  const unexpected = personal === undefined && items.length === 0
  // Decided by words, which can be wrong. A mark by the mail service is not in doubt.
  const doubtful = marked === undefined && personal !== undefined && subjectIsNews(message)
  return check(mailResultSchema, {
    items,
    complete: true,
    parserVersion,
    fetchedAt: now.toISOString(),
    warnings: [
      ...(unexpected ? ['nothing recognized: a mail without news, or a new layout'] : []),
      ...(doubtful ? [`taken for ${personal}, but its subject reads like news`] : []),
    ],
  })
}

/** From a mail in the inbox to what it announces. Only a mail that is proven to come from a retailer is opened. */
export async function readMail(
  summary: MailSummary,
  {
    source,
    readers,
    now,
    readerNames = [],
  }: {
    source: Pick<MailSource, 'open'>
    readers: readonly MailReader[]
    now: Date
    /** What retailers call the inbox's owner. It comes from private settings, and keeps the name out of announcements. */
    readerNames?: readonly string[]
  },
): Promise<MailOutcome> {
  let reason = 'not from a recorded sender'
  for (const reader of readers) {
    const sender = checkSender(summary.headers, reader.senders)
    if (!sender.ok) {
      if (sender.reason !== 'not from a recorded sender') reason = sender.reason
      continue
    }
    const { retailer } = reader
    const message = await readMessage(await source.open(summary.id))
    if (!message.ok) return { outcome: 'unreadable', retailer, reason: message.reason }
    const result = readAnnouncements(
      { ...message.value, readerNames: [...message.value.readerNames, ...readerNames] },
      reader,
      new Date(summary.receivedAt),
      now,
    )
    return result.ok
      ? { outcome: 'read', retailer, result: result.value }
      : { outcome: 'unreadable', retailer, reason: result.reason }
  }
  return { outcome: 'ignored', reason }
}
