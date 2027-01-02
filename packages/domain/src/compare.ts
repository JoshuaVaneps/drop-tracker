import type { Announcement, AnnouncementKind, Release, Sale } from './announcement.js'
import type { AnnouncementEventType } from './contracts.js'
import { comparableName } from './text.js'

/**
 * Is an email news, or a reminder of something we know? A wrong "reminder" hides an alert and nobody notices, so two
 * announcements are joined only on good grounds. Two alerts for one release are the smaller harm (ADR 0010).
 */

/** An announcement as we remember it. All mails about one release share one. */
export interface KnownAnnouncement {
  id: string
  kind: AnnouncementKind
  retailer: string
  /** From the first mail. It never changes, or that mail would look new when it is read again. */
  name: string
  release: Release
  firstAnnouncedAt: string
  lastAnnouncedAt: string
  /** How many events it has led to. 0 when it was already in the inbox. */
  revision: number
  productUrl?: string | undefined
  pageUrl?: string | undefined
  /** The biggest one told so far, so that "last day of 50% off" after an "extra 20% off" is no news. */
  sale?: Sale | undefined
}

export type NewsReason = 'FIRST' | 'NEW_DATE' | 'BIGGER_SALE'
export interface AnnouncementNews {
  type: AnnouncementEventType
  reason: NewsReason
  /** For `announcementKey`. */
  revision: number
}

export interface AnnouncementChange {
  /** The release this is about, or undefined for a new one. */
  id: string | undefined
  /** What to remember from now on. */
  next: Omit<KnownAnnouncement, 'id'>
  /** Missing when nobody needs to hear about it. */
  news?: AnnouncementNews
}

const EVENT_TYPE = {
  DROP: 'DROP_ANNOUNCED',
  RESTOCK: 'RESTOCK_ANNOUNCED',
  SALE: 'SALE_ANNOUNCED',
} as const satisfies Record<AnnouncementKind, AnnouncementEventType>

/** What a reader calls a release that it found no name for. Two of these are never joined by name alone. */
export const NAMELESS = { DROP: 'New drop', RESTOCK: 'Restock', SALE: 'Sale' } as const

const HOUR = 3_600_000
const DAY = 24 * HOUR
/**
 * How long the same name still means the same release: five days from the first mail, or one day after the release date if that is
 * later. Counted from the last mail, a weekly "New arrivals" would be one endless reminder. Clearly less than a week, or whether
 * the next weekly mail is news would depend on the minute it is sent.
 */
const STILL_THE_SAME = 5 * DAY
const AFTER_RELEASE = DAY

/** The last moment a release date can mean. A day ends in Los Angeles. */
function endOf(release: Release): number | undefined {
  if (release.precision === 'unknown') return undefined
  if (release.precision === 'time') return Date.parse(release.at)
  return Date.parse(`${release.on}T00:00:00Z`) + DAY + 8 * HOUR
}

const ZONES = { CT: 'America/Chicago', MT: 'America/Denver', PT: 'America/Los_Angeles' } as const
/** The day a person would name. Of a time, the day in the zone its own words name, and otherwise in New York. */
function dayOf(release: Release): string | undefined {
  if (release.precision === 'unknown') return undefined
  if (release.precision === 'day') return release.on
  const zone = /\b(?:CT|MT|PT)\b/.exec(release.words)?.[0] as keyof typeof ZONES | undefined
  const timeZone = zone ? ZONES[zone] : 'America/New_York'
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(Date.parse(release.at))
}

interface Span {
  first: number
  last: number
  until: number
}
function spanOf(known: KnownAnnouncement): Span {
  const first = Date.parse(known.firstAnnouncedAt)
  const last = Date.parse(known.lastAnnouncedAt)
  const released = endOf(known.release) ?? first
  const until = Math.max(first + STILL_THE_SAME, released + AFTER_RELEASE, last)
  return { first, last, until }
}

function isSameThing(mail: Announcement, known: KnownAnnouncement): boolean {
  if (mail.kind !== known.kind || mail.retailer !== known.retailer) return false
  if (mail.productUrl !== undefined && known.productUrl !== undefined)
    return mail.productUrl === known.productUrl
  const name = comparableName(mail.name)
  if (name !== comparableName(known.name)) return false
  // Without a name, only the very same mail is the same release.
  return (
    name !== comparableName(NAMELESS[mail.kind]) ||
    [known.firstAnnouncedAt, known.lastAnnouncedAt].some(
      (at) => Date.parse(at) === Date.parse(mail.announcedAt),
    )
  )
}

function findRelease(mail: Announcement, all: readonly KnownAnnouncement[]): KnownAnnouncement | undefined {
  const at = Date.parse(mail.announcedAt)
  const [best] = all
    .filter((known) => isSameThing(mail, known))
    .map((known) => ({ known, span: spanOf(known) }))
    .filter(({ span }) => at >= span.first - STILL_THE_SAME && at <= span.until)
    .map(({ known, span }) => ({
      known,
      // The same product address is better ground than the same name.
      byName: mail.productUrl !== undefined && mail.productUrl === known.productUrl ? 0 : 1,
      distance: Math.max(span.first - at, at - span.last, 0),
      first: span.first,
    }))
    .sort((a, b) => a.byName - b.byName || a.distance - b.distance || a.first - b.first)
  return best?.known
}

/** What we know about the date after one more mail. Of two that agree, the more exact one stays. */
function newerRelease(
  before: Release,
  now: Release,
  announcedAt: number,
): { release: Release; isNews: boolean } {
  const end = endOf(now)
  if (end === undefined) return { release: before.precision === 'unknown' ? now : before, isNews: false }
  const agrees =
    before.precision === 'time' && now.precision === 'time'
      ? endOf(before) === end
      : dayOf(before) === dayOf(now)
  if (agrees) return { release: now.precision === 'time' ? now : before, isNews: false }
  // "Available since Monday" changes what we know, and there is nothing left to wait for.
  return { release: now, isNews: end > announcedAt }
}

/**
 * Compares one announcement from a mail with the ones we know.
 *
 * Give it mails oldest first. Read the other way round, several releases with one name can become one.
 * `connectedAt` is when the inbox was first connected. Mail from before then is remembered without an alert.
 *
 * It knows nothing about websites. That an email and a website tell one person the same thing is decided when alerts are made
 * (P4-03): here it would hide the news from people who asked for only one of the two.
 */
export function compareAnnouncement(
  mail: Announcement,
  known: readonly KnownAnnouncement[],
  { connectedAt }: { connectedAt: string },
): AnnouncementChange {
  const at = Date.parse(mail.announcedAt)
  const mayTell = at >= Date.parse(connectedAt)
  const type = EVENT_TYPE[mail.kind]
  const before = findRelease(mail, known)

  if (!before) {
    const { kind, retailer, name, release, announcedAt, productUrl, pageUrl, sale } = mail
    return {
      id: undefined,
      next: {
        kind,
        retailer,
        name,
        release,
        firstAnnouncedAt: announcedAt,
        lastAnnouncedAt: announcedAt,
        revision: mayTell ? 1 : 0,
        productUrl,
        pageUrl,
        sale,
      },
      ...(mayTell && { news: { type, reason: 'FIRST', revision: 1 } }),
    }
  }

  const { id, ...rest } = before
  const next = { ...rest, productUrl: before.productUrl ?? mail.productUrl }
  if (at <= Date.parse(before.lastAnnouncedAt)) {
    // Read again, or read late. What a newer mail said stands.
    if (at < Date.parse(before.firstAnnouncedAt)) next.firstAnnouncedAt = mail.announcedAt
    return { id, next }
  }

  const { release, isNews } = newerRelease(before.release, mail.release, at)
  const percent = mail.sale?.percentOff ?? 0
  const biggest = before.sale?.percentOff ?? 0
  const isBigger = percent > biggest
  next.release = release
  next.lastAnnouncedAt = mail.announcedAt
  next.pageUrl = mail.pageUrl ?? before.pageUrl
  if (percent >= biggest) next.sale = mail.sale
  const reason = isBigger ? 'BIGGER_SALE' : isNews ? 'NEW_DATE' : undefined
  if (reason === undefined || !mayTell) return { id, next }
  next.revision = before.revision + 1
  return { id, next, news: { type, reason, revision: next.revision } }
}
