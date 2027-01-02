import { compareScan } from '@drop-tracker/domain'
import type { KnownCatalog, ScanResult } from '@drop-tracker/domain'
import { buildProduct, networkTo, startFakeRetailer } from '@drop-tracker/testing'
import type { FakeRetailer, Mode } from '@drop-tracker/testing'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { fakeRetailer } from '../sources/fake-retailer/adapter.js'
import type { PageAdapter } from './adapter.js'
import { pageAdapters } from './adapters.js'
import { nextAttempt } from './next-attempt.js'
import { scanPage } from './scan-page.js'
import type { PageOutcome, ScanOptions } from './scan-page.js'
import { findAll, readTree, textOf } from './tree.js'

const NOW = new Date('2027-01-04T15:00:00Z')
const HALF_HOUR = 1_800_000
const catalog = (count: number) => Array.from({ length: count }, (_, i) => buildProduct(i + 1))

/** Every adapter, with a shop on this machine that speaks its language. A later adapter joins this list. */
describe.each([{ name: 'the fake retailer', adapter: fakeRetailer, start: startFakeRetailer }])(
  'FE-01 the contract of every page adapter: $name',
  ({ adapter, start }) => {
    let shop: FakeRetailer
    beforeEach(async () => {
      shop = await start({ slowMs: 5_000 })
      shop.setCatalog(catalog(20))
    })
    afterEach(() => shop.close())

    const scan = (options: Partial<ScanOptions> = {}, changes: Partial<PageAdapter> = {}) =>
      scanPage({ ...adapter, ...changes }, { now: NOW, network: networkTo(shop.url), ...options })
    const scanned = async (...args: Parameters<typeof scan>): Promise<ScanResult> => {
      const result = await scan(...args)
      if (result.outcome !== 'read') throw new Error(JSON.stringify(result))
      return result.scan
    }

    test('it reads the whole listing over its pages', async () => {
      const { items, ...rest } = await scanned()
      expect(rest).toEqual({
        complete: true,
        parserVersion: adapter.parserVersion,
        fetchedAt: NOW.toISOString(),
        warnings: [],
      })
      expect(new Set(items.map((one) => one.externalProductId)).size).toBe(20)
      expect(items[0]).toEqual({
        externalProductId: 'P0001',
        externalColorId: 'C01',
        canonicalUrl: 'https://shop.example/p/P0001?color=C01',
        name: 'Example Item 1',
        color: 'Slate',
        variants: ['S', 'M', 'L'].map((size) => ({
          externalVariantId: `P0001-C01-${size}`,
          sizeLabel: size,
          availability: size === 'L' ? 'OUT_OF_STOCK' : 'IN_STOCK',
          priceMinor: 3_995,
          currency: 'USD',
        })),
      })
      expect(shop.requests).toHaveLength(2)
    })

    test('SCN-14 what the shop changes is told, and a failure changes nothing', async () => {
      const settings = { outOfStockFreshMs: 2.5 * HALF_HOUR, hasReliableStock: adapter.hasReliableStock }
      let known: KnownCatalog = { products: [] }
      const look = async (n: number) => {
        const result = await scan({ now: new Date(NOW.getTime() + n * HALF_HOUR) })
        // SCN-14: without a scan there is nothing to compare, so nothing that is known can change.
        if (result.outcome !== 'read') return result.outcome
        const { next, events } = compareScan(result.scan, known, settings)
        known = next
        return events.map((event) => event.type)
      }
      expect(await look(0)).toEqual([])
      shop.addProduct(buildProduct(21))
      shop.addProduct(buildProduct(1, { colorId: 'C02', color: 'Ink' }))
      expect((await look(1)).toString()).toBe('NEW_COLORWAY,NEW_PRODUCT')
      shop.setStock('P0005', 'C01', 'L', 'unknown')
      expect(await look(2)).toEqual([])
      const before = known
      shop.setMode('error')
      expect(await look(3)).toBe('failed')
      shop.setMode('malformed')
      expect(await look(3.1)).toBe('quarantined')
      expect(known).toBe(before)
      shop.setMode('ok')
      shop.setStock('P0005', 'C01', 'L', 'in')
      shop.setStock('P0006', 'C01', 'L', 'in')
      // P0006 was confirmed sold out at 2, and P0005 at 1.
      expect(await look(3.4)).toEqual(['RESTOCK', 'RESTOCK'])
    })

    test.each<[Mode, string]>([
      ['error', 'server-error'],
      ['rate-limited', 'rate-limited'],
      ['forbidden', 'forbidden'],
      ['moved-away', 'refused'],
      ['slow', 'timeout'],
    ])('SCN-14 "%s" is recorded as an error, and nothing is read', async (mode, problem) => {
      shop.setMode(mode)
      const result = await scan({ timeoutMs: 200 })
      expect(result).toMatchObject({ outcome: 'failed', problem })
      expect(result).not.toHaveProperty('scan')
      expect(shop.requests).toHaveLength(1)
    })

    test.each<[Mode, RegExp]>([
      ['challenge', /not the listing/],
      ['malformed', /not the listing|language/],
      ['other-country', /language/],
      ['empty', /empty/],
      ['foreign-link', /recorded hosts/],
    ])('SCN-16 "%s" is set aside', async (mode, reason) => {
      shop.setMode(mode)
      const result = await scan()
      expect(result).toEqual({ outcome: 'quarantined', reason: expect.stringMatching(reason) as string })
    })

    test('SCN-16 most of the last products missing is set aside, half of them is not', async () => {
      const last = catalog(20).map((one) => one.id)
      shop.setCatalog(catalog(9))
      expect(await scan({ lastProductIds: last })).toMatchObject({ outcome: 'quarantined' })
      shop.setCatalog(catalog(10))
      expect(await scan({ lastProductIds: last })).toMatchObject({ outcome: 'read' })
    })

    test('SCN-16 new ids for everything is set aside, and many new products are not', async () => {
      const last = catalog(6).map((one) => one.id)
      shop.setCatalog(catalog(6).map((one) => ({ ...one, id: `X${one.id}` })))
      expect(await scan({ lastProductIds: last })).toMatchObject({ outcome: 'quarantined' })
      shop.setCatalog(catalog(20))
      expect(await scan({ lastProductIds: last })).toMatchObject({ outcome: 'read' })
      shop.setCatalog(catalog(1))
      expect(await scan({ lastProductIds: ['P0007', 'P0008', 'P0009'] })).toMatchObject({ outcome: 'read' })
    })

    test('a page that fails after the first makes the whole scan fail', async () => {
      const network = networkTo(shop.url)
      let count = 0
      const request: typeof network.request = (...args) => {
        if (++count === 2) shop.setMode('error')
        return network.request(...args)
      }
      expect(await scan({ network: { ...network, request } })).toMatchObject({ outcome: 'failed' })
    })

    test('a tracking code never reaches an observation', async () => {
      shop.setCatalog(catalog(3))
      shop.setMode('tracking-link')
      const { items } = await scanned()
      expect(items[0]?.canonicalUrl).toBe('https://shop.example/p/P0001?color=C01')
    })

    test('a longer listing than we may read is not complete', async () => {
      const result = await scanned({}, { maxPages: 1 })
      expect(result).toMatchObject({
        complete: false,
        warnings: ['the listing has more pages than we may read'],
      })
      expect(result.items).toHaveLength(12)
      expect(shop.requests).toHaveLength(1)
    })

    test('a listing that changes between two pages is not complete', async () => {
      const network = networkTo(shop.url)
      let count = 0
      const request: typeof network.request = (...args) => {
        if (++count === 2) shop.addProduct(buildProduct(21))
        return network.request(...args)
      }
      expect(await scanned({ network: { ...network, request } })).toMatchObject({ complete: false })
    })

    test('"unchanged" is not empty, and is asked only about a listing of one page', async () => {
      const many = await scan()
      expect(many).not.toHaveProperty('validators')
      shop.setCatalog(catalog(5))
      const first = await scan()
      const validators = first.outcome === 'read' ? first.validators : undefined
      expect(validators?.etag).toBeDefined()
      expect(await scan({ validators })).toEqual({ outcome: 'unchanged' })
      shop.setStock('P0001', 'C01', 'L', 'in')
      expect(await scan({ validators })).toMatchObject({ outcome: 'read' })
    })

    test('what we know of the first page is not said about the second', async () => {
      const network = networkTo(shop.url)
      const sent: unknown[] = []
      const request: typeof network.request = (options, onResponse) => {
        sent.push((options.headers as Record<string, string>)['if-none-match'])
        return network.request(options, onResponse)
      }
      await scan({ validators: { etag: '"old"' }, network: { ...network, request } })
      expect(sent).toEqual(['"old"', undefined])
    })

    test('SCN-48 without an approval nothing is requested', async () => {
      expect(await scan({}, { approvedOn: undefined })).toEqual({ outcome: 'not-approved' })
      expect(shop.requests).toHaveLength(0)
    })

    test('it waits between pages, and can be stopped there', async () => {
      const start = performance.now()
      await scan({}, { pauseMs: 120 })
      expect(performance.now() - start).toBeGreaterThan(100)
      const stopped = await scan({ signal: AbortSignal.timeout(300) }, { pauseMs: 60_000 })
      expect(stopped).toMatchObject({ outcome: 'failed', problem: 'stopped' })
    })
  },
)

describe('SCN-16 a page that an adapter cannot read', () => {
  let shop: FakeRetailer
  beforeEach(async () => {
    shop = await startFakeRetailer()
    shop.setCatalog(catalog(5))
  })
  afterEach(() => shop.close())
  const scan = (parse: PageAdapter['parse']) =>
    scanPage({ ...fakeRetailer, parse }, { now: NOW, network: networkTo(shop.url) })

  test('is set aside also when the adapter breaks', async () => {
    const result = await scan(() => {
      throw new Error('a secret of the page')
    })
    expect(result).toEqual({ outcome: 'quarantined', reason: 'could not be read' })
  })

  test('is set aside when one item is wrong, without repeating it', async () => {
    const result = await scan(() => ({
      ok: true,
      value: { items: [{ externalProductId: 'secret' }], total: 1, next: undefined },
    }))
    expect(result.outcome).toBe('quarantined')
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  test.each([
    ['to itself', '/new-arrivals', 'read', 1],
    ['to another site', 'https://elsewhere.example/new-arrivals', 'failed', 1],
    ['to nowhere', 'https://', 'quarantined', 1],
  ])('a next page that leads %s ends the scan', async (_, next, outcome, requests) => {
    const result = await scan((html) => {
      const page = fakeRetailer.parse(html)
      return page.ok ? { ok: true, value: { ...page.value, next } } : page
    })
    expect(result.outcome).toBe(outcome)
    if (result.outcome === 'read') expect(result.scan.complete).toBe(false)
    expect(shop.requests).toHaveLength(requests)
  })

  test.each([
    ['an unknown word for stock', 'data-stock="in"', 'data-stock="few"'],
    ['a price that is no number', 'data-minor="3995"', 'data-minor="39.95 or less"'],
    ['a price left out', 'data-minor="3995"', 'data-minor=""'],
    ['a product without an id', 'data-product="P0001"', 'data-product=""'],
    ['a total that is no number', 'data-total="5"', 'data-total="many"'],
  ])('%s is set aside', async (_, from, to) => {
    const result = await scan((html) => fakeRetailer.parse(html.replace(from, to)))
    expect(result.outcome).toBe('quarantined')
  })
})

describe('SCN-15 when to ask again', () => {
  const after = (outcome: PageOutcome, failuresInARow = 1) =>
    nextAttempt(outcome, { intervalMs: HALF_HOUR, failuresInARow })
  const failed = (problem: 'rate-limited' | 'timeout' | 'forbidden' | 'refused', retryAfterMs?: number) =>
    ({ outcome: 'failed', problem, reason: '', ...(retryAfterMs !== undefined && { retryAfterMs }) }) as const

  test('a healthy page is asked at its interval', () => {
    expect(after({ outcome: 'unchanged' }, 0)).toEqual({ health: 'HEALTHY', waitMs: HALF_HOUR })
  })

  test.each(['forbidden', 'refused'] as const)('"%s" stops it until a person looks', (problem) => {
    expect(after(failed(problem))).toEqual({ health: 'PAUSED', waitMs: undefined })
  })

  test('each failure in a row waits longer, up to a day, and stays visible', () => {
    const waits = [1, 2, 3, 10, 2_000].map((n) => after(failed('timeout'), n))
    expect(waits.map(({ waitMs = 0 }) => waitMs / HALF_HOUR)).toEqual([2, 4, 8, 48, 48])
    expect(new Set(waits.map(({ health }) => health))).toEqual(new Set(['DEGRADED']))
  })

  test('an interval longer than a day is not made shorter', () => {
    const intervalMs = 100 * 3_600_000
    expect(nextAttempt(failed('timeout'), { intervalMs, failuresInARow: 1 }).waitMs).toBe(intervalMs)
  })

  test('Retry-After is a minimum', () => {
    expect(after(failed('rate-limited', 10 * HALF_HOUR)).waitMs).toBe(10 * HALF_HOUR)
    expect(after(failed('rate-limited', 1_000)).waitMs).toBe(2 * HALF_HOUR)
  })

  test('a page we do not trust three times in a row stops it', () => {
    const doubt = { outcome: 'quarantined', reason: '' } as const
    expect(after(doubt, 2)).toMatchObject({ health: 'DEGRADED' })
    expect(after(doubt, 3)).toMatchObject({ health: 'PAUSED' })
    expect(after({ outcome: 'not-approved' })).toMatchObject({ health: 'PAUSED' })
  })
})

test('SCN-48 no website is switched on', () => {
  expect(pageAdapters).toEqual([])
})

describe('ARCH-3 a hostile page', () => {
  test.each([
    ['endless nesting', '<div>'.repeat(1_000_000), /inside each other/],
    ['endless elements', '<br>'.repeat(1_200_000), /too many elements/],
  ])('with %s is refused quickly', (_, html, reason) => {
    const start = performance.now()
    const tree = readTree(html)
    expect(tree.ok ? '' : tree.reason).toMatch(reason)
    expect(performance.now() - start).toBeLessThan(5_000)
  })

  test('only gives text, and runs nothing', () => {
    const tree = readTree('<p title="a">one <b>two</b>&#60;i&#62;</p><p>three</p>')
    expect(tree.ok && findAll(tree.value, 'p').map(textOf)).toEqual(['one two<i>', 'three'])
  })
})
