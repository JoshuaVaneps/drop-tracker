import { accept, cleanText, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'
import PostalMime from 'postal-mime'
import type { Email } from 'postal-mime'
import { MAX_LINE, visibleText } from './html.js'

/** A mail as a person would read it. */
export interface Message {
  subject: string
  /** Names of the headers, in lower case. */
  headers: ReadonlySet<string>
  lines: readonly string[]
  /** Addresses in the mail, as text. They are never requested. */
  links: readonly string[]
}

/** The largest real one seen was 145 KB. */
export const MAX_MAIL_BYTES = 2_000_000
const LIMITS = {
  maxNestingDepth: 10,
  maxPartCount: 100,
  maxHeadersSize: 256_000,
  // A mail inside a mail was written by someone else. It is never read as part of this one.
  forceRfc822Attachments: true,
}
const LINK = /https:\/\/[^\s<>()[\]{}"'\\]+/g

const asLines = (text: string): string[] =>
  text
    .split('\n', 5_000)
    .map((line) => cleanText(line.slice(0, MAX_LINE * 2)).slice(0, MAX_LINE))
    .filter((line, i, all) => line !== '' && line !== all[i - 1])

export async function readMessage(raw: Uint8Array): Promise<Result<Message>> {
  if (raw.byteLength > MAX_MAIL_BYTES) return refuse('is too large')
  let email: Email
  try {
    email = await PostalMime.parse(raw, LIMITS)
  } catch {
    return refuse('is not built like a mail, or has too many parts')
  }
  const text = email.text ?? ''
  const html = visibleText(email.html ?? '')
  if (!html.ok) return html
  const lines = html.value.lines.length > 0 ? html.value.lines : asLines(text)
  const subject = cleanText(email.subject ?? '').slice(0, MAX_LINE)
  if (!subject && lines.length === 0) return refuse('has nothing to read')
  return accept({
    subject,
    headers: new Set(email.headers.map(({ key }) => key)),
    lines,
    // The text version often has the real address where the HTML has only a tracking one.
    links: [...(text.match(LINK) ?? []), ...html.value.links],
  })
}
