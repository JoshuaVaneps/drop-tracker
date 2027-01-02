import { describe, expect, test } from 'vitest'
import { buildObservation, buildScan, buildSizes } from '@drop-tracker/testing'
import { compareScan, scanResultSchema } from './index.js'
import type { Availability, KnownCatalog, ScanResult, ScanSettings } from './index.js'

type Item = ReturnType<typeof buildObservation>

const SCAN_MS = 30 * 60_000
/** The time of the n-th scan, half an hour after the one before. */
const time = (n: number) => new Date(Date.UTC(2027, 0, 4, 15) + n * SCAN_MS).toISOString()
const SETTINGS = { outOfStockFreshMs: 2.5 * SCAN_MS, hasReliableStock: true }

const P1 = buildObservation()
const P2 = buildObservation({ externalProductId: 'P2', name: 'Example Hoodie' })
const color = (externalColorId: string, changes: Partial<Item> = {}) =>
  buildObservation({ externalColorId, color: externalColorId, ...changes })
const sizes = (stock: Record<string, Availability>) => buildObservation({ variants: buildSizes(stock) })

/** Scans one page again and again, as the worker will, and remembers what each scan changed. */
function page({
  known = { products: [] },
  ...changes
}: Partial<ScanSettings> & { known?: KnownCatalog } = {}) {
  let state = known
  let count = 0
  const scan = (items: Item[], how: Partial<ScanResult> & { n?: number } = {}) => {
    const { n = count, ...rest } = how
    count = n + 1
    const result = compareScan(buildScan(items, { fetchedAt: time(n), ...rest }), state, {
      ...SETTINGS,
      ...changes,
    })
    state = result.next
    return result.events
  }
  const size = (id = 'M') =>
    state.products[0]?.colors[0]?.variants.find(({ externalVariantId }) => externalVariantId === id)
  return { scan, size, state: () => state }
}
const types = (events: readonly { type: string }[]) => events.map(({ type }) => type)

describe('SCN-01 the first complete scan is a baseline', () => {
  test('it saves everything and tells nothing', () => {
    const { scan, state } = page()
    expect(scan([P1, P2])).toEqual([])
    expect(state()).toMatchObject({ baselineAt: time(0), products: [{ name: P1.name }, { name: P2.name }] })
  })

  test('partial scans before it tell nothing and are no baseline', () => {
    const { scan, state } = page()
    expect(scan([P1], { complete: false })).toEqual([])
    expect(scan([P1, P2], { complete: false })).toEqual([])
    expect(state().baselineAt).toBeUndefined()
    expect(scan([P1, P2, color('C2')])).toEqual([])
    expect(state().baselineAt).toBe(time(2))
  })

  test('an empty page is none, or everything after it would be news', () => {
    const { scan } = page()
    scan([])
    expect(scan([P1])).toEqual([])
    expect(types(scan([P1, P2]))).toEqual(['NEW_PRODUCT'])
  })

  test('a scan made before the baseline, and read after it, tells nothing', () => {
    const { scan } = page()
    scan([P1], { n: 5 })
    expect(scan([P1, color('C2'), P2], { n: 3 })).toEqual([])
  })

  test('there is one baseline, and later scans do not move it', () => {
    const { scan, state } = page()
    scan([P1])
    scan([P1], { n: 5 })
    expect(state().baselineAt).toBe(time(0))
    expect(types(scan([P1, P2], { n: 3 }))).toEqual(['NEW_PRODUCT'])
  })
})

test('SCN-02 the same page again tells nothing, and only says that it was seen', () => {
  const { scan, state } = page()
  scan([P1, P2])
  const before = state()
  expect(scan([P1, P2])).toEqual([])
  const text = JSON.stringify(before.products)
  // firstSeenAt is the one time that stays.
  expect(JSON.stringify(state().products).replaceAll(time(1), time(0))).toBe(text)
})

describe('SCN-03 a product not seen before', () => {
  test('is news once', () => {
    const { scan } = page()
    scan([P1])
    expect(scan([P1, P2])).toEqual([{ type: 'NEW_PRODUCT', externalProductId: 'P2' }])
    expect(scan([P1, P2])).toEqual([])
  })

  test('is news from a partial scan too, because it is really there', () => {
    const { scan } = page()
    scan([P1])
    expect(types(scan([P2], { complete: false }))).toEqual(['NEW_PRODUCT'])
  })
})

describe('SCN-04 stock we never knew is no evidence', () => {
  test('unknown to in stock is not a restock', () => {
    const { scan, size } = page()
    scan([sizes({ M: 'UNKNOWN' })])
    expect(size()).toMatchObject({ availability: 'UNKNOWN', revision: 0 })
    expect(size()?.lastConfirmedAt).toBeUndefined()
    expect(scan([sizes({ M: 'IN_STOCK' })])).toEqual([])
    expect(size()).toMatchObject({ availability: 'IN_STOCK', revision: 0, lastConfirmedAt: time(1) })
  })

  test('but an unknown in between does not undo what was confirmed', () => {
    const { scan, size } = page()
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    scan([sizes({ M: 'UNKNOWN' })])
    expect(size()).toMatchObject({
      availability: 'OUT_OF_STOCK',
      lastConfirmedAt: time(0),
      lastObservedAt: time(1),
    })
    expect(types(scan([sizes({ M: 'IN_STOCK' })]))).toEqual(['RESTOCK'])
  })
})

test('SCN-05 out of stock to in stock is one restock, of that size only', () => {
  const { scan, size } = page()
  scan([sizes({ M: 'OUT_OF_STOCK', L: 'OUT_OF_STOCK', S: 'IN_STOCK' })])
  const back = sizes({ M: 'IN_STOCK', L: 'OUT_OF_STOCK', S: 'IN_STOCK' })
  expect(scan([back])).toEqual([
    {
      type: 'RESTOCK',
      externalProductId: 'P1',
      externalColorId: 'C1',
      externalVariantId: 'M',
      revision: 1,
    },
  ])
  expect(size()).toMatchObject({ availability: 'IN_STOCK', revision: 1 })
  expect(scan([back])).toEqual([])
})

describe('SCN-06 a new color of a known product', () => {
  test('is news once', () => {
    const { scan } = page()
    scan([P1])
    expect(scan([P1, color('C2')])).toEqual([
      { type: 'NEW_COLORWAY', externalProductId: 'P1', externalColorId: 'C2' },
    ])
    expect(scan([P1, color('C2')])).toEqual([])
  })

  test('is news too after a partial scan of a product we had seen in full', () => {
    const { scan } = page()
    scan([P1])
    scan([P1], { complete: false })
    expect(types(scan([P1, color('C2')]))).toEqual(['NEW_COLORWAY'])
  })

  test('is no news when the source only now gives its colors an id', () => {
    const { scan } = page()
    scan([buildObservation({ externalColorId: undefined })])
    expect(scan([P1, color('C2')])).toEqual([])
    expect(types(scan([P1, color('C2'), color('C3')]))).toEqual(['NEW_COLORWAY'])
  })

  test('is no news without an id, because a name of a color may change', () => {
    const { scan } = page()
    scan([P1])
    expect(scan([P1, buildObservation({ externalColorId: undefined, color: 'Ink' })])).toEqual([])
  })
})

describe('SCN-07 a new product with several colors', () => {
  test('is one piece of news', () => {
    const { scan } = page()
    scan([P2])
    expect(types(scan([P2, color('C1'), color('C2'), color('C3')]))).toEqual(['NEW_PRODUCT'])
  })

  test('also when a partial scan showed only one of its colors first', () => {
    const { scan } = page()
    scan([P2])
    expect(types(scan([color('C1')], { complete: false }))).toEqual(['NEW_PRODUCT'])
    expect(scan([color('C1'), color('C2')], { complete: false })).toEqual([])
    expect(scan([P2, color('C1'), color('C2'), color('C3')])).toEqual([])
    expect(types(scan([P2, color('C4')]))).toEqual(['NEW_COLORWAY'])
  })
})

describe('SCN-08 other details', () => {
  test('a new order, name, address or price is remembered and is no news', () => {
    const { scan, state } = page()
    scan([P1, P2])
    const changed = buildObservation({
      name: 'Training Tee 2.0',
      canonicalUrl: 'https://shop.example/products/tee',
      color: 'Graphite',
      variants: buildSizes({ M: 'IN_STOCK' }).map((one) => ({ ...one, priceMinor: 2_500 })),
    })
    expect(scan([P2, changed])).toEqual([])
    expect(state().products[0]).toMatchObject({
      name: 'Training Tee 2.0',
      canonicalUrl: 'https://shop.example/products/tee',
      firstSeenAt: time(0),
      lastSeenAt: time(1),
      colors: [{ label: 'Graphite', firstSeenAt: time(0), variants: [{ priceMinor: 2_500 }] }],
    })
  })

  test('a detail that is missing this time is kept, and a scan read late changes none', () => {
    const { scan, state } = page()
    const imageUrl = 'https://shop.example/tee.jpg'
    scan([buildObservation({ category: 'Tops', imageUrl })], { n: 1 })
    const bare = {
      color: undefined,
      variants: [{ externalVariantId: 'M', availability: 'IN_STOCK' as const }],
    }
    scan([buildObservation({ ...bare, name: 'New name' })], { n: 3 })
    const old = {
      name: 'Old name',
      color: 'Old color',
      category: 'Old',
      imageUrl: 'https://shop.example/old.jpg',
    }
    scan([buildObservation(old)], { n: 2 })
    expect(state().products).toMatchObject([
      {
        name: 'New name',
        category: 'Tops',
        lastSeenAt: time(3),
        colors: [
          {
            label: 'Slate',
            imageUrl,
            lastSeenAt: time(3),
            variants: [{ sizeLabel: 'M', priceMinor: 3_995, currency: 'USD', lastObservedAt: time(3) }],
          },
        ],
      },
    ])
  })
})

describe('SCN-09 what a scan does not show', () => {
  test('is neither sold out nor gone, and is no news when it returns', () => {
    const { scan, state } = page()
    scan([P1, P2])
    const before = state().products[1]
    expect(scan([P1])).toEqual([])
    expect(state().products[1]).toEqual(before)
    expect(scan([P1, P2])).toEqual([])
  })

  test('a size or a color that is missing stays as it was', () => {
    const { scan, state } = page()
    scan([sizes({ M: 'IN_STOCK', L: 'IN_STOCK' }), color('C2')])
    scan([sizes({ M: 'IN_STOCK' })])
    const [product] = state().products
    expect(product?.colors.map((one) => one.externalColorId)).toEqual(['C1', 'C2'])
    expect(product?.colors[0]?.variants[1]).toMatchObject({
      availability: 'IN_STOCK',
      lastObservedAt: time(0),
    })
  })

  test('a partial scan confirms no stock, and the next complete one still tells of the restock', () => {
    const { scan, size } = page()
    scan([sizes({ M: 'IN_STOCK', L: 'OUT_OF_STOCK' })])
    const turned = [sizes({ M: 'OUT_OF_STOCK', L: 'IN_STOCK' })]
    expect(scan(turned, { complete: false })).toEqual([])
    expect(size('M')).toMatchObject({ availability: 'IN_STOCK', lastConfirmedAt: time(0) })
    expect(size('L')).toMatchObject({ availability: 'OUT_OF_STOCK', lastConfirmedAt: time(0) })
    expect(scan(turned)).toMatchObject([{ type: 'RESTOCK', externalVariantId: 'L' }])
  })
})

describe('SCN-10 an old "out of stock" is no evidence', () => {
  const back = [sizes({ M: 'IN_STOCK' })]

  test('after too long there is no restock, and the new state counts from then on', () => {
    const { scan, size } = page()
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    expect(scan(back, { n: 3 })).toEqual([])
    expect(size()).toMatchObject({ availability: 'IN_STOCK', revision: 1, lastConfirmedAt: time(3) })
  })

  test('the limit itself is still fresh, and each confirmation starts again', () => {
    const { scan } = page({ outOfStockFreshMs: 2 * SCAN_MS })
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    expect(types(scan(back, { n: 3 }))).toEqual(['RESTOCK'])
  })
})

describe('SCN-11 stock that cannot be compared', () => {
  test('a size never seen before is no restock', () => {
    const { scan, size } = page()
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    expect(scan([sizes({ M: 'OUT_OF_STOCK', L: 'IN_STOCK' })])).toEqual([])
    expect(size('L')).toMatchObject({ availability: 'IN_STOCK', revision: 0 })
  })

  test('the same size of another color is another size', () => {
    const { scan } = page()
    scan([sizes({ M: 'OUT_OF_STOCK' }), color('C2', { variants: [] })])
    expect(scan([sizes({ M: 'OUT_OF_STOCK' }), color('C2')])).toEqual([])
  })

  test('a source without reliable stock confirms nothing, and can still show a new product', () => {
    const { scan, size } = page({ hasReliableStock: false })
    scan([sizes({ M: 'OUT_OF_STOCK' })])
    expect(types(scan([sizes({ M: 'IN_STOCK' }), P2]))).toEqual(['NEW_PRODUCT'])
    expect(size()?.availability).toBe('UNKNOWN')
  })

  test('a source that gives its colors no id can still show a restock', () => {
    const { scan } = page()
    const plain = (M: Availability) =>
      buildObservation({ externalColorId: undefined, variants: buildSizes({ M }) })
    scan([plain('OUT_OF_STOCK')])
    expect(scan([plain('IN_STOCK')])).toMatchObject([{ type: 'RESTOCK', externalColorId: null }])
  })
})

test('SCN-12 a second real restock is a second event, with another revision', () => {
  const { scan } = page()
  const states = ['OUT_OF_STOCK', 'IN_STOCK', 'OUT_OF_STOCK', 'IN_STOCK'] as const
  const events = states.flatMap((M) => scan([sizes({ M })]))
  expect(types(events)).toEqual(['RESTOCK', 'RESTOCK'])
  expect(new Set(events.map((event) => event.type === 'RESTOCK' && event.revision)).size).toBe(2)
})

describe('SCN-13 a product another source already showed', () => {
  /** What a second source starts with: the same products, none of them listed there yet. */
  const elsewhere = (items: Item[], baselineAt?: string): KnownCatalog => {
    const first = page()
    first.scan(items)
    return { baselineAt, products: first.state().products.map((one) => ({ ...one, isListedHere: false })) }
  }

  test('is listed here from now on, and neither it nor its other colors are news', () => {
    const { scan, state } = page({ known: elsewhere([P1], time(0)) })
    expect(scan([P1, color('C2')], { n: 1 })).toEqual([])
    expect(state().products).toMatchObject([{ isListedHere: true, firstSeenAt: time(0) }])
    expect(types(scan([P1, color('C3')]))).toEqual(['NEW_COLORWAY'])
  })

  test('the baseline of the second source does not hide a restock from the first', () => {
    const { scan, size } = page({ known: elsewhere([sizes({ M: 'OUT_OF_STOCK' })]) })
    expect(scan([sizes({ M: 'IN_STOCK' })], { n: 1 })).toEqual([])
    expect(size()).toMatchObject({ availability: 'OUT_OF_STOCK', revision: 0, lastConfirmedAt: time(0) })
    expect(types(scan([sizes({ M: 'IN_STOCK' })]))).toEqual(['RESTOCK'])
  })
})

test('DATA-2 in any scans, a restock follows a fresh "out of stock" of a complete scan, and reading again tells nothing', () => {
  // A small generator with a fixed start, so a failure can be repeated.
  let seed = 20_270_102
  const random = (below: number) => {
    seed = (seed * 48_271) % 2_147_483_647
    return seed % below
  }
  const pick = <T>(...options: T[]): T => options[random(options.length)] as T
  const stock = () => pick<Availability>('IN_STOCK', 'OUT_OF_STOCK', 'UNKNOWN')
  let restocks = 0
  for (let round = 0; round < 300; round++) {
    const { scan, state } = page()
    let n = 0
    const scans = Array.from({ length: 12 }, () => ({
      how: { n: (n += pick(1, 1, 2, 3)), complete: random(4) > 0 },
      items: ['P1', 'P2', 'P3']
        .flatMap((externalProductId) =>
          ['C1', 'C2'].map((id) =>
            color(id, { externalProductId, variants: buildSizes({ M: stock(), L: stock() }) }),
          ),
        )
        .filter(() => random(3) > 0),
    }))
    const times = new Map<string, { availability: Availability; n: number }>()
    const told = new Set<string>()
    for (const { how, items } of scans) {
      for (const event of scan(items, how)) {
        // One key for each event, as the database will ask.
        const key = JSON.stringify(event)
        expect(told.has(key)).toBe(false)
        told.add(key)
        if (event.type !== 'RESTOCK') continue
        restocks++
        const last = times.get(
          [event.externalProductId, event.externalColorId, event.externalVariantId].join(),
        )
        expect(how.complete).toBe(true)
        expect(last?.availability).toBe('OUT_OF_STOCK')
        expect((how.n - (last?.n ?? 0)) * SCAN_MS).toBeLessThanOrEqual(SETTINGS.outOfStockFreshMs)
      }
      const before = state()
      expect(scan(items, how)).toEqual([])
      expect(state()).toEqual(before)
      for (const item of how.complete ? items : []) {
        for (const { externalVariantId, availability } of item.variants) {
          if (availability === 'UNKNOWN') continue
          const id = [item.externalProductId, item.externalColorId, externalVariantId].join()
          times.set(id, { availability, n: how.n })
        }
      }
    }
    const end = state()
    expect(scans.flatMap(({ items, how }) => scan(items, how))).toEqual([])
    expect(state().products.map((one) => one.externalProductId)).toEqual(
      end.products.map((one) => one.externalProductId),
    )
  }
  // Without any, the loop would have proved nothing.
  expect(restocks).toBeGreaterThan(100)
})

test('TEST-2 the builders make valid scans', () => {
  expect(scanResultSchema.safeParse(buildScan([P1, P2, color('C2')])).success).toBe(true)
})
