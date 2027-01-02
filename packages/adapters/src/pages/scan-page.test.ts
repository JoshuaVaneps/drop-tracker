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
describe.each([
  {
    name: 'the fake retailer',
    adapter: fakeRetailer,
    start: startFakeRetailer,
    pageSize: 12,
    /** What `buildProduct(1)` has to become. */
    first: {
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
    },
    /** As many products inside each other, and as many sizes in them, as `readTree` allows. */
    hostile: `<html lang="en-US"><main data-total="1">${'<article data-product="P1">'.repeat(390)}<a href="/p/1">x</a>${'<li data-stock="in">S</li>'.repeat(99_000)}`,
  },
])('FE-01 the contract of every page adapter: $name', ({ adapter, start, pageSize, first, hostile }) => {
  let shop: FakeRetailer
  beforeEach(async () => {
    shop = await start({ slowMs: 5_000 })
    shop.setCatalog(catalog(20))
  })
  afterEach(() => shop.close())

  const scan = (options: Partial<ScanOptions> = {}, changes: Partial<PageAdapter> = {}) =>
    scanPage(
      { ...adapter, pauseMs: 0, minEntries: 2, ...changes },
      { now: NOW, network: networkTo(shop.url), ...options },
    )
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
    expect(items[0]).toEqual(first)
    expect(shop.requests).toHaveLength(Math.ceil(20 / pageSize))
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

  const entriesOf = async (products: ReturnType<typeof catalog>, changes: Partial<ScanOptions> = {}) => {
    shop.setCatalog(products)
    const result = await scan(changes)
    return result.outcome === 'read' ? result.entries : result.outcome
  }

  test('SCN-16 most of the last entries missing is set aside, half of them is not', async () => {
    const lastEntries = await entriesOf(catalog(20))
    if (typeof lastEntries === 'string') throw new Error(lastEntries)
    expect(lastEntries).toHaveLength(20)
    expect(await entriesOf(catalog(9), { lastEntries })).toBe('quarantined')
    expect(await entriesOf(catalog(10), { lastEntries })).toHaveLength(10)
    // The same entry more than once counts once.
    const repeated = [...lastEntries.slice(0, 4), ...Array<string>(20).fill(lastEntries[19] ?? '')]
    expect(await entriesOf(catalog(10), { lastEntries: repeated })).toHaveLength(10)
  })

  test.each([6, 3])(
    'SCN-16 new ids for all %i products or colors are set aside, and new products are not',
    async (count) => {
      const lastEntries = await entriesOf(catalog(count))
      if (typeof lastEntries === 'string') throw new Error(lastEntries)
      const newIds = catalog(20).map((one) => ({ ...one, id: `X${one.id}` }))
      expect(await entriesOf(newIds, { lastEntries })).toBe('quarantined')
      const newColors = catalog(20).map((one) => ({ ...one, colorId: 'K77' }))
      expect(await entriesOf(newColors, { lastEntries })).toBe('quarantined')
      expect(await entriesOf(catalog(20), { lastEntries })).toHaveLength(20)
    },
  )

  test('SCN-16 one product with many colors may leave, and one product may change its color', async () => {
    const many = ['C01', 'C02', 'C03', 'C04', 'C05'].map((colorId) => buildProduct(1, { colorId }))
    const others = catalog(5).slice(1)
    const lastEntries = await entriesOf([...many, ...others])
    if (typeof lastEntries === 'string') throw new Error(lastEntries)
    expect(await entriesOf(others, { lastEntries })).toHaveLength(4)
    const [other] = others
    if (!other) throw new Error('no product')
    const two = await entriesOf([other, buildProduct(9)])
    if (typeof two === 'string') throw new Error(two)
    expect(
      await entriesOf([{ ...other, colorId: 'C08' }, buildProduct(8)], { lastEntries: two }),
    ).toHaveLength(2)
  })

  test('SCN-16 a few changes in a very short listing are believed', async () => {
    const lastEntries = await entriesOf(catalog(3))
    if (typeof lastEntries === 'string') throw new Error(lastEntries)
    const [one] = catalog(1)
    if (!one) throw new Error('no product')
    expect(await entriesOf([one, buildProduct(8)], { lastEntries })).toHaveLength(2)
  })

  test('SCN-16 a nearly empty first page, or another currency, is set aside', async () => {
    shop.setCatalog(catalog(5))
    expect(await scan({}, { minEntries: 6 })).toMatchObject({ outcome: 'quarantined' })
    expect(await scan({}, { minEntries: 5 })).toMatchObject({ outcome: 'read' })
    expect(await scan({}, { currency: 'CAD' })).toMatchObject({ outcome: 'quarantined' })
  })

  test('SCN-16 a page built to be slow does not stop everything else', () => {
    const start = performance.now()
    adapter.parse(hostile)
    expect(performance.now() - start).toBeLessThan(3_000)
  })

  test.each<Mode>(['error', 'malformed'])(
    'SCN-15 after one scan that gives "%s", the next restock is still told',
    async (mode) => {
      const settings = { outOfStockFreshMs: 2.5 * HALF_HOUR, hasReliableStock: true }
      const at = (ms: number) => ({ now: new Date(NOW.getTime() + ms) })
      const before = compareScan(await scanned(at(0)), { products: [] }, settings).next
      shop.setMode(mode)
      const { waitMs = NaN } = nextAttempt(await scan(at(HALF_HOUR)), {
        intervalMs: HALF_HOUR,
        failuresInARow: 1,
        doubtsInARow: 1,
      })
      shop.setMode('ok')
      shop.setStock('P0001', 'C01', 'L', 'in')
      const { events } = compareScan(await scanned(at(HALF_HOUR + waitMs)), before, settings)
      expect(events.map((event) => event.type)).toEqual(['RESTOCK'])
    },
  )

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
    expect(items[0]?.canonicalUrl).toBe(first.canonicalUrl)
  })

  test('a longer listing than we may read is not complete', async () => {
    const result = await scanned({}, { maxPages: 1 })
    expect(result).toMatchObject({
      complete: false,
      warnings: ['the listing has more pages than we may read'],
    })
    expect(result.items).toHaveLength(pageSize)
    expect(shop.requests).toHaveLength(1)
    // With them, the next scan would say "unchanged" and look healthy.
    expect(await scan({}, { maxPages: 1 })).not.toHaveProperty('validators')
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
    // A new parser may read the same page differently.
    expect(await scan({ validators }, { parserVersion: 'next' })).toMatchObject({ outcome: 'read' })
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
    await scan({
      validators: { etag: '"old"', parserVersion: adapter.parserVersion },
      network: { ...network, request },
    })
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
})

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

  test('is set aside also when it has very many mistakes', async () => {
    const result = await scan(() => ({
      ok: true,
      value: { items: [{ variants: Array<object>(90_000).fill({}) }], total: 1, next: undefined },
    }))
    expect(result).toMatchObject({ outcome: 'quarantined' })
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
    if (result.outcome === 'read')
      expect(result.scan).toMatchObject({ complete: false, warnings: ['the pages lead in a circle'] })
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
  const after = (outcome: PageOutcome, failuresInARow = 1, doubtsInARow = 0) =>
    nextAttempt(outcome, { intervalMs: HALF_HOUR, failuresInARow, doubtsInARow })
  const failed = (
    problem: 'rate-limited' | 'timeout' | 'forbidden' | 'refused' | 'stopped',
    retryAfterMs?: number,
  ) =>
    ({ outcome: 'failed', problem, reason: '', ...(retryAfterMs !== undefined && { retryAfterMs }) }) as const

  test('a healthy page is asked at its interval', () => {
    expect(after({ outcome: 'unchanged' }, 0)).toEqual({ health: 'HEALTHY', waitMs: HALF_HOUR })
  })

  test('a listing that is never read to its end is not called healthy', () => {
    const scan = { items: [], parserVersion: '1', fetchedAt: NOW.toISOString(), warnings: [] }
    const read = (complete: boolean) =>
      after({ outcome: 'read', entries: [], scan: { ...scan, complete } }, 0)
    expect(read(true)).toEqual({ health: 'HEALTHY', waitMs: HALF_HOUR })
    expect(read(false)).toEqual({ health: 'DEGRADED', waitMs: HALF_HOUR })
  })

  test('stopping it ourselves says nothing about the website', () => {
    expect(after(failed('stopped'), 7)).toEqual({ health: undefined, waitMs: HALF_HOUR })
  })

  test.each(['forbidden', 'refused'] as const)('"%s" stops it until a person looks', (problem) => {
    expect(after(failed(problem))).toEqual({ health: 'PAUSED', waitMs: undefined })
  })

  test('each failure in a row waits longer, up to a day, and stays visible', () => {
    const waits = [1, 2, 3, 10, 2_000].map((n) => after(failed('timeout'), n))
    expect(waits.map(({ waitMs = 0 }) => waitMs / HALF_HOUR)).toEqual([1, 2, 4, 48, 48])
    expect(new Set(waits.map(({ health }) => health))).toEqual(new Set(['DEGRADED']))
  })

  test('an interval longer than a day is not made shorter', () => {
    const intervalMs = 100 * 3_600_000
    expect(nextAttempt(failed('timeout'), { intervalMs, failuresInARow: 1, doubtsInARow: 0 }).waitMs).toBe(
      intervalMs,
    )
  })

  test('Retry-After is a minimum', () => {
    expect(after(failed('rate-limited', 10 * HALF_HOUR)).waitMs).toBe(10 * HALF_HOUR)
    expect(after(failed('rate-limited', 1_000)).waitMs).toBe(HALF_HOUR)
  })

  test('a page we do not trust three times in a row stops it', () => {
    const doubt = { outcome: 'quarantined', reason: '' } as const
    expect(after(doubt, 5, 2)).toMatchObject({ health: 'DEGRADED' })
    expect(after(doubt, 3, 3)).toMatchObject({ health: 'PAUSED' })
    expect(after({ outcome: 'not-approved' })).toMatchObject({ health: 'PAUSED' })
  })
})

test('SCN-48 no website is switched on', () => {
  expect(pageAdapters).toEqual([])
})

describe('ARCH-3 a hostile page', () => {
  test.each([
    ['nesting that closes again', '<b>'.repeat(2_300) + '</b>'.repeat(2_300), /inside each other/],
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
