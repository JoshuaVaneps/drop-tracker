import { NAMELESS, canonicalAddress, cleanText } from '@drop-tracker/domain'
import type { AddressRules, Announcement, Release, Sale } from '@drop-tracker/domain'
import { releaseFrom, sentencesOf } from './dates.js'
import type { Message } from './message.js'

/** What retailers' mails have in common. A retailer's own reader says what is special about its mail. */

/** Words that look like news and are not. They are taken out before looking for news. */
const NOT_NEWS =
  /\b(?:prices?|savings) (?:just |have |has )*drop(?:ped|s)?\b|\bprice drops?\b|\bdrop (?:everything|a size|us|by|in|off|out)\b|\blaunch your\b|\blast (?:call|chance)\b[^.!?,+]*|\b(?:no|not|never|won['’]t|without)\b[^.!?,+]{0,20}\brestock\w*|\bfinal sale\b|\bsale collection\b|(?:\bsales?|\boff|\bdeals?|\boffers?|\bdiscounts?|\bshipping) (?:is|are) (?:\w+ )?(?:back(?! in stock)|live)\b/giu
const DROP =
  /\bnew (?:[\p{L}\d-]+ )?(?:arrivals?|collections?|releases?|styles|colors?)\b|\bnew for \w+|\bjust (?:landed|dropped|launched|hit)\b|\bdrops?\b|\bcollection\b|\blaunch(?:es|ing|ed)?\b|\bcoming soon\b|\b(?:is|are|now) live\b|\bavailable now\b|\bnow available\b|(?<!\bcheck )\bout now\b/iu
const IN_STOCK_AGAIN = /\brestock(?:s|ed|ing)?\b|\bback in stock\b/iu
const IS_BACK =
  /(?<!\bwe )(?:\bis|\bare|\bthey['’]re|\bit['’]s) (?:finally |officially |now )?back\b|\bback again\b/iu
/** An entry of a menu, or an invitation that stands in every mail. */
const INVITATION = /^(?:shop|explore|browse|see|view)\b|^(?:the |our |all )?new arrivals$/i

const OWN_GOODS = '(?:order|package|shipment|delivery|return|refund|receipt|payment|password|account)'
const ORDER_STATUS = new RegExp(
  String.raw`\border #?\d|\border (?:(?:is|was|has been) )?(?:confirmed|received|placed|shipped|delivered|cancell?ed|delayed)\b|^your (?:\w+ ){0,2}${OWN_GOODS}\b|\byour (?:\w+ ){0,2}${OWN_GOODS} (?:is|has|was|will)\b|\b(?:verify|reset|confirm) your (?:\w+ )?(?:e-?mail|password|account|address|identity)\b|\bhas shipped\b|\bout for delivery\b|\bhow did we do\b`,
  'i',
)
const ORDER_MENTION = new RegExp(String.raw`\byour (?:\w+ )?${OWN_GOODS}\b`, 'i')
const ABOUT_A_CART =
  /\byour (?:cart|bag) (?:is|misses|awaits|expires)\b|\b(?:left|waiting|still|saved)\b[^.!?]*\bin your (?:cart|bag)\b|\bleft (?:something|these|this) behind\b/i
const CART_MENTION = /\bin your (?:cart|bag)\b|\bcomplete your (?:purchase|order)\b/i
const DISCOUNT_IN_CART =
  /\b(?:appl(?:y|ies|ied)|shown|marked|taken|reflected)\b[^.!?]*\bin your (?:cart|bag)\b/i
const NEW_MEMBER =
  /\b(?:intro|introductory|welcome) offer\b|\byour (?:first|next) (?:order|purchase)\b|\bdiscount code is\b|\bnew (?:vips?|members?)\b|\bwhen you (?:join|become)\b|\bbecome a (?:vip|member)\b/i

const FOOTER =
  /\bunsubscribe\b|\byou (?:are receiving|received|'re receiving) this\b|\ball rights reserved\b|\bprivacy policy\b|\bin your account\b|\bvisit (?:us|one of our stores)\b/i

const PERCENT =
  /(?<upTo>\bup to (?:an? )?(?:extra |additional )?|\bas much as )?(?<from>\b\d{1,2} ?%? ?[-–] ?)?\b(?<percent>\d{1,2}) ?(?:%|percent) ?(?:off|discount)\b|\bsave (?<saveUpTo>up to )?(?:an? )?(?:extra |additional )?(?<save>\d{1,2}) ?(?:%|percent)|(?<halfUpTo>\bup to )?\b(?<half>half) (?:off|price)\b/gi
const SALE = /\bsale\b|\bbogo\b|\bbuy one,? get one\b|\bprices? (?:just )?drop(?:s|ped)?\b/i
const NAMED_SALE = /(?:\p{Lu}[\p{L}'’&-]* ){1,4}(?:Sale|SALE)\b/u
const MEMBERS =
  /\bvips?\b|\bmembers?[ -](?:only|exclusive)\b|\bmembers (?:get|save|take|enjoy)\b|\b(?:for|exclusive to) members\b/i
const EVERYONE = /\bnon-?(?:vips?|members?)\b|\bguests?\b|\bfor everyone\b/i
/** Fine print about another offer, or about what this one leaves out. */
const ANOTHER_OFFER =
  /\bcombined with\b|\bexclud(?:es|ing|ed)\b|\bexclusions?\b|\bno\b[^.]*\b(?:needed|required|necessary)\b/i

/** Lines after the subject that count as the message itself. Further down are product tiles. */
const LEAD = 15
const isFinePrint = (line: string): boolean => line.startsWith('*') && /\boffer\b/i.test(line)
/** Real mails have one or two. Reading dates is slow, so the rest is not read. */
const MAX_FINE_PRINT = 5
/** A headline is often cut over lines: "Up to", "50%", "off". Each of these endings waits for the next line. */
const UNFINISHED =
  /\b(?:up to(?: an extra)?|save|extra)$|(?:^|\s)\d{1,2} ?%$|^(?:drops|dropping|launches|launching|lands|landing|coming|available|arriving|starts|starting)\W*$/i

export function leadOf({ lines }: Message): string[] {
  // Some mails begin with "Unsubscribe | View in browser". Fine print is read on its own.
  const body = lines.filter((line, i) => !(i < 2 && FOOTER.test(line)) && !isFinePrint(line))
  const end = body.findIndex((line) => FOOTER.test(line))
  const joined: string[] = []
  for (const line of body.slice(0, end === -1 ? LEAD : Math.min(end, LEAD))) {
    const last = joined.at(-1)
    if (last !== undefined && UNFINISHED.test(last)) joined[joined.length - 1] = `${last} ${line}`
    else joined.push(line)
  }
  return joined
}

interface Percentage {
  percent: number
  upTo: boolean
}

const percentagesIn = (lines: readonly string[]): Percentage[] =>
  lines
    .flatMap((line) => [...line.matchAll(PERCENT)])
    .map(({ groups = {} }) => ({
      percent: groups.half === undefined ? Number(groups.percent ?? groups.save) : 50,
      upTo: (groups.upTo ?? groups.saveUpTo ?? groups.halfUpTo ?? groups.from) !== undefined,
    }))
    .filter(({ percent }) => percent > 0)

const news = (line: string): string => line.replace(NOT_NEWS, ' ')
const isSale = (line: string): boolean => SALE.test(line.replace(/\bfinal sale\b/gi, ' '))
const isDrop = (line: string): boolean => DROP.test(news(line))
const isRestock = (line: string): boolean => IN_STOCK_AGAIN.test(news(line)) || IS_BACK.test(news(line))
const mentionsOffer = (line: string): boolean => isSale(line) || percentagesIn([line]).length > 0

/** A code made for one person, such as PPQ3ZK4P9X. A public one has words in it: SUMMER30, 3DAYS40OFF. */
const hasPersonalCode = (lines: readonly string[]): boolean =>
  lines.some((line) =>
    (line.match(/\b[A-Z0-9]{8,16}\b/g) ?? []).some(
      (code) =>
        (code.match(/\d+(?=[A-Z])/g) ?? []).length >= 2 && !/OFF|DAY|NEW|SAVE|SALE|VIP|FREE|YEAR/.test(code),
    ),
  )

/** Why a mail is for one person and announces nothing, or undefined when it may announce something. */
export function personalReason(message: Message): string | undefined {
  const { subject } = message
  const lead = leadOf(message)
  const top = [subject, ...lead]
  const namesNews = isDrop(subject) || isRestock(subject) || isSale(subject)
  if (ORDER_STATUS.test(subject)) return 'about an order or account'
  if (!namesNews && !mentionsOffer(subject) && ORDER_MENTION.test(subject)) return 'about an order or account'
  if (top.some((line) => ABOUT_A_CART.test(line))) return 'a cart reminder'
  if (NEW_MEMBER.test(subject)) return 'an offer for a new member'
  if (hasPersonalCode(top)) return 'a personal code'
  // These words also stand below real news, so a subject that names news goes first.
  if (namesNews) return undefined
  if (top.some((line) => CART_MENTION.test(line) && !DISCOUNT_IN_CART.test(line))) return 'a cart reminder'
  if (lead.some((line) => NEW_MEMBER.test(line))) return 'an offer for a new member'
  return undefined
}

/** True when the subject alone would be news, so that calling such a mail personal is worth a second look. */
export const subjectIsNews = ({ subject }: Message): boolean =>
  isDrop(subject) || isRestock(subject) || mentionsOffer(subject)

const TITLE =
  /(?:[\p{Lu}\d][\p{L}\d'’&-]* ){1,5}(?:[Dd]rop|DROP|[Cc]ollection|COLLECTION|[Aa]rrivals|ARRIVALS)\b/u
const GENERIC = new Set(
  'a again all and are arrival arrivals available back collection drop for here in is it its just latest live new now of our out release releases restock restocked stock styles the this to your'.split(
    ' ',
  ),
)
/** The words that tell one release from another. */
const tellingWords = (text: string): string[] =>
  (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter((word) => !GENERIC.has(word))

/** Whether a text names the person the mail was sent to. */
const namesReader = (text: string, readerNames: readonly string[]): boolean => {
  const words = new Set(text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [])
  return readerNames
    .flatMap((name) => name.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [])
    .some((name) => words.has(name))
}

/**
 * What to call it: the title inside the subject if there is one, and otherwise the subject, without a greeting. A name that
 * we know to be the reader's never stays: then there is no title.
 */
export function titleFrom(subject: string, readerNames: readonly string[] = []): string | undefined {
  const text = cleanText(subject)
  const greeting = /^[^,!:]{1,60}[,!:]\s*/.exec(text)?.[0] ?? ''
  const plain = (namesReader(greeting, readerNames) ? text.slice(greeting.length) : text)
    .replace(/^(?:hey|hi|hello|dear|good (?:morning|afternoon|evening))\b[^,!:]{0,40}[,!:]\s*/i, '')
    .replace(/^\p{Lu}[\p{L}'’-]{1,20}, /u, '')
    .replace(
      /^(?:restock(?: alert)?|new(?: (?:drop|collection|arrivals?|release))?|sale|drop(?: alert)?|just (?:dropped|landed)|now live|available now|back (?:again|in stock)|plus)\s*(?:[:|]|\s[-–—]\s)\s*/i,
      '',
    )
  const title = TITLE.exec(plain)?.[0].replace(/^(?:your|our|shop|the) /i, '')
  const best = title !== undefined && tellingWords(title).length > 0 ? title : plain
  const name = best.slice(0, 200).trim()
  return name === '' || namesReader(name, readerNames) ? undefined : name
}

interface Offer {
  name: string
  sale: Sale
}

/**
 * The terms of a sale. The subject goes first, then the first lines. Fine print only adds to a sale that one of them
 * announced, because it also speaks of other offers.
 */
function offerIn(
  subject: string,
  lead: readonly string[],
  terms: readonly string[],
  readerNames: readonly string[],
): Offer | undefined {
  const own = lead.filter((line) => !NEW_MEMBER.test(line))
  const named = [subject, ...own]
    .map((line) =>
      NAMED_SALE.exec(line.replace(/\bfinal sale\b/gi, ' '))?.[0].replace(
        /^(?:(?:shop|the|our|all|now) )+/i,
        '',
      ),
    )
    .find((name) => name !== undefined && !/^sale$/i.test(name) && !namesReader(name, readerNames))
  const announced = [percentagesIn([subject]), percentagesIn(own)].find((found) => found.length > 0)
  // The word "sale" alone may be an entry of a menu, unless it is in the subject.
  if (!announced && named === undefined && !isSale(subject)) return undefined
  const inTerms = percentagesIn(terms)
  const offers = announced ?? inTerms
  const largest = offers.reduce((most, { percent }) => Math.max(most, percent), 0)
  // Two different percentages mean that the larger one is not for everything.
  const upTo =
    offers.some((one) => one.percent !== largest || one.upTo) ||
    inTerms.some((one) => one.percent === largest && one.upTo)
  const isAboutIt = (line: string): boolean => {
    const found = percentagesIn([line])
    return found.length === 0 ? isSale(line) : found.some(({ percent }) => percent === largest)
  }
  const about = [
    ...[subject, ...own].filter(isAboutIt),
    ...terms.filter((line) => percentagesIn([line]).length === 0 || isAboutIt(line)),
  ]
  return {
    name: named ?? (largest > 0 ? `${upTo ? 'Up to ' : ''}${largest}% off` : NAMELESS.SALE),
    sale: {
      ...(largest > 0 && { percentOff: largest }),
      upTo,
      membersOnly: about.some((line) => MEMBERS.test(line) && !EVERYONE.test(line)),
    },
  }
}

// The whole path, in plain words. Anything else could carry a code that identifies the person.
const PLACE = String.raw`^https://[^/]+(?:/[a-z]{2}(?:-[a-z]{2})?)?`
const PAGE = new RegExp(String.raw`${PLACE}/collections/[a-z\d-]+$`, 'i')
const PRODUCT = new RegExp(String.raw`${PLACE}(?:/collections/[a-z\d-]+)?/products/[a-z\d-]+$`, 'i')

function addressesIn({ links }: Message, rules: AddressRules, pattern: RegExp): [string, number][] {
  const counts = new Map<string, number>()
  for (const link of links) {
    const address = canonicalAddress(link, rules)
    if (address.ok && pattern.test(address.value)) {
      counts.set(address.value, (counts.get(address.value) ?? 0) + 1)
    }
  }
  return [...counts].sort(([, a], [, b]) => b - a)
}

/** The page a mail is about. Two that are linked equally often name no single one. */
function pageIn(message: Message, rules: AddressRules, kind: Announcement['kind']) {
  const pages = addressesIn(message, rules, PAGE).filter(
    ([address]) => kind === 'SALE' || !/\/collections\/[^/]*(?:sale|clearance|outlet|gift)/.test(address),
  )
  const [page, second] = pages
  return page && page[1] !== second?.[1] ? { pageUrl: page[0] } : {}
}

/** The product with this name. Its address later says that a mail and a website mean the same thing, so a guess would hide news. */
function productIn(message: Message, rules: AddressRules, name: string) {
  const words = tellingWords(name)
  const products = addressesIn(message, rules, PRODUCT).filter(([address]) => {
    const slug = tellingWords(address.slice(address.lastIndexOf('/') + 1))
    const [fewer, more] = slug.length < words.length ? [slug, words] : [words, slug]
    return fewer.length > 0 && fewer.every((word) => more.includes(word))
  })
  const [product] = products
  return product && products.length === 1 ? { productUrl: product[0] } : {}
}

const RELEASES = /\b(?:drop(?:s|ping)|launch(?:es|ing)?|lands|landing|releas(?:es|ing)|go(?:es|ing)? live)\b/i
const OFFER_RUNS = /\b(?:starts?|starting|begins?|valid|kicks? off)\b/i

/** Everything a mail announces: a drop, a restock and a sale, at most one of each. */
export function announcementsIn(
  message: Message,
  { retailer, addresses, arrived }: { retailer: string; addresses: AddressRules; arrived: Date },
): Announcement[] {
  const { subject } = message
  const lead = leadOf(message)
  const terms = message.lines
    .filter(isFinePrint)
    .slice(0, MAX_FINE_PRINT)
    .flatMap(sentencesOf)
    .filter((sentence) => !ANOTHER_OFFER.test(sentence))
  const offer = offerIn(subject, lead, terms, message.readerNames)
  // The subject says what a mail is about. The first lines are asked only when it says nothing, because nearly every
  // sale mail also invites the reader to "shop the collection". Only "back in stock" is never such an invitation.
  const body = lead.filter((line) => !INVITATION.test(line))
  const silent = !isRestock(subject) && !isDrop(subject) && !mentionsOffer(subject)
  const first = silent ? body.slice(0, 6) : [subject]
  const inBody = body.find((line) => IN_STOCK_AGAIN.test(news(line)) && tellingWords(line).length > 0)
  const restock = first.some(isRestock) ? subject : inBody
  const drop = first.some((line) => isDrop(line) && !isRestock(line)) && restock !== subject

  const aboutOffer = (line: string): boolean =>
    !RELEASES.test(line) && (mentionsOffer(line) || (offer !== undefined && OFFER_RUNS.test(line)))
  const common = { retailer, announcedAt: arrived.toISOString() }
  const released = (name: string, kind: 'DROP' | 'RESTOCK', release: Release): Announcement => ({
    ...common,
    kind,
    name,
    release,
    ...pageIn(message, addresses, kind),
    ...productIn(message, addresses, name),
  })
  const items: Announcement[] = []
  if (drop || restock !== undefined) {
    const release = releaseFrom([subject, ...lead.filter((line) => !aboutOffer(line))], arrived)
    if (drop) items.push(released(titleFrom(subject, message.readerNames) ?? NAMELESS.DROP, 'DROP', release))
    // A restock further down has its own line, and only that line can say when.
    if (restock !== undefined) {
      const own = restock === subject && !drop ? release : releaseFrom([restock], arrived)
      items.push(released(titleFrom(restock, message.readerNames) ?? NAMELESS.RESTOCK, 'RESTOCK', own))
    }
  }
  if (offer) {
    const own = items.length === 0 ? [subject, ...lead] : [subject, ...lead].filter(aboutOffer)
    items.push({
      ...common,
      kind: 'SALE',
      name: offer.name,
      release: releaseFrom([...own, ...terms], arrived),
      ...pageIn(message, addresses, 'SALE'),
      sale: offer.sale,
    })
  }
  return items
}
