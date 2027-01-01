import { canonicalAddress, cleanText } from '@drop-tracker/domain'
import type { AddressRules, Announcement, Sale } from '@drop-tracker/domain'
import { releaseFrom } from './dates.js'
import type { Message } from './message.js'

/** What retailers' mails have in common. A retailer's own reader says what is special about its mail. */

const DROP =
  /\bnew (?:[\p{L}\d-]+ )?(?:arrivals?|collections?|releases?|styles|colors?)\b|\bnew for \w+|\bjust (?:landed|dropped|launched|hit)\b|(?<!\bprice )\bdrops?\b(?! (?:by|in|off|out)\b)|\bcollection\b|\blaunch(?:es|ing|ed)?\b|\bcoming soon\b/iu
const RESTOCK =
  /\brestock(?:s|ed|ing)?\b|\bback in stock\b|(?<!\bwe )(?:\bis|\bare|\bthey're|\bthey’re|\bit's|\bit’s) back\b/iu
const ABOUT_AN_ORDER =
  /\border #?\d|\byour (?:\w+ )?(?:order|package|shipment|delivery|return|refund|receipt|payment|password|account)\b|\b(?:verify|reset|confirm) your\b|\bhas shipped\b|\bout for delivery\b|\bhow did we do\b/i
const ABOUT_A_CART =
  /\b(?:your|the) (?:cart|bag) (?:is|misses|awaits|expires)\b|\bin your (?:cart|bag)\b|\bcomplete your (?:purchase|order)\b|\bleft (?:something|these|this) behind\b/i
const ABOUT_A_NEW_MEMBER =
  /\b(?:intro|introductory|welcome) offer\b|\byour (?:first|next) (?:order|purchase)\b|\bdiscount code is\b/i
const FOOTER =
  /\bunsubscribe\b|\byou (?:are receiving|received|'re receiving) this\b|\ball rights reserved\b|\bprivacy policy\b|\bin your account\b|\bvisit (?:us|one of our stores)\b/i
const PERCENT =
  /(?<upTo>\bup to |\bas much as )?\b(?<percent>\d{1,2}) ?% ?(?:off|discount)\b|\bsave (?<saveUpTo>up to )?(?<save>\d{1,2}) ?%/gi
const NAMED_SALE = /(?:\p{Lu}[\p{L}'’&-]* ){1,4}(?:Sale|SALE)\b/u
const SALE = /\bsale\b/i
const MEMBERS = /\bvips?\b|\bmembers?[ -](?:only|exclusive)\b|\bfor members\b|\bexclusive to members\b/i

/** Lines after the subject that count as the message itself. Further down are product tiles and menus. */
const LEAD = 15

export function leadOf({ lines }: Message): string[] {
  const end = lines.findIndex((line) => FOOTER.test(line))
  return lines.slice(0, end === -1 ? LEAD : Math.min(end, LEAD))
}

/** A code made for one person, such as PPQ3ZK4P9X. A public one reads like words: SUMMER30. */
const hasPersonalCode = (lines: readonly string[]): boolean =>
  lines.some((line) =>
    (line.match(/\b[A-Z0-9]{8,16}\b/g) ?? []).some((code) => (code.match(/\d+(?=[A-Z])/g) ?? []).length >= 2),
  )

/** Why a mail is for one person and announces nothing, or undefined when it may announce something. */
export function personalReason(message: Message): string | undefined {
  const lead = leadOf(message)
  const top = [message.subject, ...lead]
  if (ABOUT_AN_ORDER.test(message.subject)) return 'about an order or account'
  if (top.some((line) => ABOUT_A_CART.test(line))) return 'a cart reminder'
  if (top.some((line) => ABOUT_A_NEW_MEMBER.test(line))) return 'an offer for a new member'
  if (hasPersonalCode(top)) return 'a personal code'
  return undefined
}

const TITLE =
  /(?:[\p{Lu}\d][\p{L}\d'’&-]* ){1,5}(?:[Dd]rop|DROP|[Cc]ollection|COLLECTION|[Aa]rrivals|ARRIVALS)\b/u

/** What to call it: the title inside the subject if there is one, and otherwise the subject. Never the reader's name. */
export function titleFrom(subject: string): string {
  const plain = cleanText(subject)
    .replace(/^(?:hey|hi|hello)\b[^,!:]{0,40}[,!:]\s*/i, '')
    .replace(/^\p{Lu}[\p{L}'’-]{1,20}, /u, '')
    .replace(/^(?:restock|new|sale|drop)\s*[:|]\s*/i, '')
  const title = TITLE.exec(plain)?.[0].replace(/^(?:your|our|shop|the) /i, '')
  return (title ?? plain).slice(0, 200).trim() || 'Untitled'
}

interface Offer {
  name: string
  sale: Sale
}

const mentionsOffer = (line: string): boolean => SALE.test(line) || line.search(PERCENT) !== -1

/** `finePrint` adds who a sale is for and when it starts. It is about the offer even where it does not name it. */
function offerIn(lines: readonly string[], finePrint: readonly string[] = []): Offer | undefined {
  const about = [...lines.filter(mentionsOffer), ...finePrint]
  if (about.length === 0) return undefined
  const offers = about
    .flatMap((line) => [...line.matchAll(PERCENT)])
    .map(({ groups = {} }) => ({
      percent: Number(groups.percent ?? groups.save),
      upTo: (groups.upTo ?? groups.saveUpTo) !== undefined,
    }))
    .filter(({ percent }) => percent > 0)
  const largest = offers.reduce((most, { percent }) => Math.max(most, percent), 0)
  // Two different percentages mean that the larger one is not for everything.
  const upTo = offers.some((one) => one.percent !== largest || one.upTo)
  const named = about
    .map((line) => NAMED_SALE.exec(line)?.[0].replace(/^(?:(?:shop|the|our|all|now) )+/i, ''))
    .find((name) => name !== undefined && !/^sale$/i.test(name))
  // The word "sale" alone may be an entry of a menu, unless it is the subject.
  if (largest === 0 && named === undefined && !SALE.test(lines[0] ?? '')) return undefined
  return {
    name: named ?? (largest > 0 ? `${upTo ? 'Up to ' : ''}${largest}% off` : 'Sale'),
    sale: {
      ...(largest > 0 && { percentOff: largest }),
      upTo,
      membersOnly: about.some((line) => MEMBERS.test(line)),
    },
  }
}

function pagesIn({ links }: Message, rules: AddressRules): Pick<Announcement, 'productUrl' | 'pageUrl'> {
  const counts = new Map<string, number>()
  for (const link of links) {
    const address = canonicalAddress(link, rules)
    if (address.ok) counts.set(address.value, (counts.get(address.value) ?? 0) + 1)
  }
  const found = [...counts].sort(([, a], [, b]) => b - a)
  const products = found.filter(([address]) => /\/products\/[^/]+$/.test(address))
  const pages = found.filter(([address]) => /\/collections\/[^/]+$/.test(address))
  const [product] = products
  const [page, second] = pages
  return {
    ...(product && products.length === 1 && { productUrl: product[0] }),
    ...(page && page[1] !== second?.[1] && { pageUrl: page[0] }),
  }
}

/** Everything a mail announces: at most one drop or restock, and one sale. */
export function announcementsIn(
  message: Message,
  { retailer, addresses, arrived }: { retailer: string; addresses: AddressRules; arrived: Date },
): Announcement[] {
  const { subject } = message
  const lead = leadOf(message)
  const top = [subject, ...lead]
  const finePrint = message.lines.filter((line) => line.startsWith('*') && /\boffer\b/i.test(line))
  const offer = offerIn(top, finePrint)
  const offerInSubject = offerIn([subject]) !== undefined
  // The subject says what a mail is about. The first lines are asked only when it says nothing, because nearly every
  // sale mail also invites the reader to "shop the collection".
  const evidence =
    RESTOCK.test(subject) || DROP.test(subject) || offerInSubject ? [subject] : lead.slice(0, 6)
  const kind = evidence.some((line) => RESTOCK.test(line))
    ? 'RESTOCK'
    : evidence.some((line) => DROP.test(line))
      ? 'DROP'
      : undefined
  const common = { retailer, announcedAt: arrived.toISOString(), ...pagesIn(message, addresses) }
  const aboutOffer = [...top.filter(mentionsOffer), ...finePrint]
  const notOffer = top.filter((line) => !aboutOffer.includes(line) || line === subject)
  return [
    ...(kind
      ? [{ ...common, kind, name: titleFrom(subject), release: releaseFrom(notOffer, arrived) } as const]
      : []),
    ...(offer
      ? [
          {
            ...common,
            kind: 'SALE',
            name: offer.name,
            release: releaseFrom(aboutOffer, arrived),
            sale: offer.sale,
          } as const,
        ]
      : []),
  ]
}
