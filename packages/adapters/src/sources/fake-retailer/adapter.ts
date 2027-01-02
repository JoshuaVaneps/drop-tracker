import { accept, canonicalAddress, refuse } from '@drop-tracker/domain'
import type { Availability, Result } from '@drop-tracker/domain'
import type { PageAdapter } from '../../pages/adapter.js'
import { findAll, readTree, textOf } from '../../pages/tree.js'
import type { Tag } from '../../pages/tree.js'

const ADDRESS = 'https://shop.example/new-arrivals'
const HOSTS = ['shop.example']
const STOCK = new Map<string | undefined, Availability>([
  ['in', 'IN_STOCK'],
  ['out', 'OUT_OF_STOCK'],
  ['unknown', 'UNKNOWN'],
])

function readCard(card: Tag): Result<object> {
  const [link] = findAll(card, 'a')
  const href = link?.attributes.href ?? ''
  if (!URL.canParse(href, ADDRESS)) return refuse('a product has no address')
  const address = canonicalAddress(new URL(href, ADDRESS).href, { hosts: HOSTS, keep: ['color'] })
  if (!address.ok) return refuse(`the address of a product ${address.reason}`)

  const byClass = (name: string) => findAll(card, 'p').find((one) => one.attributes.class === name)
  const price = byClass('price')?.attributes
  const sizes = findAll(card, 'li')
  return accept({
    externalProductId: card.attributes['data-product'],
    externalColorId: card.attributes['data-color'],
    canonicalUrl: address.value,
    name: textOf(link),
    color: textOf(byClass('color')),
    variants: sizes.map((size) => ({
      externalVariantId: size.attributes['data-variant'],
      sizeLabel: textOf(size),
      // A word we do not know gives nothing, which the gate refuses.
      availability: STOCK.get(size.attributes['data-stock']),
      priceMinor: Number(price?.['data-minor'] || NaN),
      currency: price?.['data-currency'],
    })),
  })
}

/** Reads the shop in `packages/testing` (S01). Every later adapter has to pass the same contract tests. */
export const fakeRetailer: PageAdapter = {
  retailer: 'example-outfitters',
  region: 'US',
  currency: 'USD',
  // It is ours, and its host cannot exist: `.example` is reserved.
  approvedOn: '2027-01-01',
  parserVersion: '1',
  address: ADDRESS,
  site: { hosts: HOSTS, paths: ['/new-arrivals'], query: ['page'] },
  minEntries: 2,
  maxPages: 3,
  pauseMs: 0,
  hasReliableStock: true,
  parse(html) {
    const tree = readTree(html)
    if (!tree.ok) return tree
    const [page] = findAll(tree.value, 'html')
    const [listing] = findAll(tree.value, 'main')
    const total = listing?.attributes['data-total'] ?? ''
    if (!listing || !/^\d{1,6}$/.test(total)) return refuse('is not the listing we know')
    if (page?.attributes.lang !== 'en-US') return refuse('is in another language or for another country')
    const items: object[] = []
    for (const card of findAll(listing, 'article')) {
      const item = readCard(card)
      if (!item.ok) return item
      items.push(item.value)
    }
    const next = findAll(listing, 'a').find(({ attributes }) => attributes.rel === 'next')
    return accept({ items, total: Number(total), next: next?.attributes.href })
  },
}
