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
  /** How many alerts it has led to. 0 when it was already in the inbox, or a website told first. */
  revision: number
  productUrl?: string | undefined
  pageUrl?: string | undefined
  sale?: Sale | undefined
}

/** Something a website showed us, and that led to an alert. */
export interface ProductNews {
  type: 'NEW_PRODUCT' | 'RESTOCK'
  /** The product's own address, after `canonicalAddress`. */
  productUrl: string
  at: string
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

/** What a reader calls a release that it found no name for. Two of these are not the same release. */
export const NAMELESS = { DROP: 'New drop', RESTOCK: 'Restock', SALE: 'Sale' } as const

const HOUR = 3_600_000
const DAY = 24 * HOUR
/**
 * How long the same name still means the same release: a week after the first mail, or after the release date if that is later.
 * Counted from the first mail and not the last, or a weekly "New arrivals" would be one endless reminder.
 */
const STILL_THE_SAME = 7 * DAY

/** The first and last moment a release date can mean. A day starts in New York and ends in Los Angeles. */
function momentsOf(release: Release): [number, number] | undefined {
  if (release.precision === 'unknown') return undefined
  if (release.precision === 'time') return [Date.parse(release.at), Date.parse(release.at)]
  const midnight = Date.parse(`${release.on}T00:00:00Z`)
  return [midnight + 4 * HOUR, midnight + DAY + 8 * HOUR]
}

interface Span {
  first: number
  last: number
  until: number
}
function spanOf(known: KnownAnnouncement): Span {
  const first = Date.parse(known.firstAnnouncedAt)
  const last = Date.parse(known.lastAnnouncedAt)
  const until = Math.max(first, momentsOf(known.release)?.[1] ?? first) + STILL_THE_SAME
  return { first, last, until: Math.max(until, last) }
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

/** What we know about the date after one more mail. A less exact date never replaces a more exact one. */
function newerRelease(
  before: Release,
  now: Release,
  announcedAt: number,
): { release: Release; isNews: boolean } {
  const moments = momentsOf(now)
  if (!moments) return { release: before.precision === 'unknown' ? now : before, isNews: false }
  const known = momentsOf(before)
  const agrees = known !== undefined && moments[0] <= known[1] && known[0] <= moments[1]
  if (agrees) return { release: now.precision === 'time' ? now : before, isNews: false }
  // "Available since Monday" changes what we know, and there is nothing left to wait for.
  return { release: now, isNews: moments[1] > announcedAt }
}

/**
 * Compares one announcement from a mail with the ones we know.
 *
 * `connectedAt` is when the inbox was first connected. Mail from before then is remembered without an alert.
 * `productNews` is what a website already told about the same products.
 */
export function compareAnnouncement(
  mail: Announcement,
  known: readonly KnownAnnouncement[],
  { connectedAt, productNews = [] }: { connectedAt: string; productNews?: readonly ProductNews[] },
): AnnouncementChange {
  const at = Date.parse(mail.announcedAt)
  const mayTell = at >= Date.parse(connectedAt)
  const type = EVENT_TYPE[mail.kind]
  const before = findRelease(mail, known)

  if (!before) {
    const { kind, retailer, name, release, announcedAt, productUrl, pageUrl, sale } = mail
    const toldByWebsite = productNews.some(
      (news) => isAbout(news, mail) && Math.abs(Date.parse(news.at) - at) <= STILL_THE_SAME,
    )
    const tell = mayTell && !toldByWebsite
    return {
      id: undefined,
      next: {
        kind,
        retailer,
        name,
        release,
        firstAnnouncedAt: announcedAt,
        lastAnnouncedAt: announcedAt,
        revision: tell ? 1 : 0,
        productUrl,
        pageUrl,
        sale,
      },
      ...(tell && { news: { type, reason: 'FIRST', revision: 1 } }),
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
  const percent = mail.sale?.percentOff
  const isBigger = percent !== undefined && percent > (before.sale?.percentOff ?? 0)
  next.release = release
  next.lastAnnouncedAt = mail.announcedAt
  next.pageUrl = mail.pageUrl ?? before.pageUrl
  if (mail.sale) next.sale = percent === undefined ? { ...before.sale, ...mail.sale } : mail.sale
  const reason = isBigger ? 'BIGGER_SALE' : isNews ? 'NEW_DATE' : undefined
  if (reason === undefined || !mayTell) return { id, next }
  next.revision = before.revision + 1
  return { id, next, news: { type, reason, revision: next.revision } }
}

const isAbout = (
  news: ProductNews,
  { kind, productUrl }: Pick<KnownAnnouncement, 'kind' | 'productUrl'>,
): boolean => productUrl === news.productUrl && kind === (news.type === 'NEW_PRODUCT' ? 'DROP' : 'RESTOCK')

/** Whether an email already led to an alert about what a website shows now, so that one release gives one alert. */
export const wasAnnounced = (news: ProductNews, known: readonly KnownAnnouncement[]): boolean =>
  known.some((one) => {
    const { first, until } = spanOf(one)
    const at = Date.parse(news.at)
    return one.revision > 0 && isAbout(news, one) && at >= first && at <= until
  })
