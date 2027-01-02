import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { buildProduct, startFakeRetailer } from './index.js'
import type { FakeRetailer, Mode } from './index.js'

let shop: FakeRetailer
beforeEach(async () => {
  shop = await startFakeRetailer({ slowMs: 5_000 })
  shop.setCatalog(Array.from({ length: 20 }, (_, i) => buildProduct(i + 1)))
})
afterEach(() => shop.close())

const read = async (path = '/new-arrivals') => {
  const res = await fetch(shop.url + path)
  return { status: res.status, headers: res.headers, html: await res.text() }
}
const ids = (html: string) => [...html.matchAll(/data-product="(\w+)"/g)].map((m) => m[1])

describe('S01 the fake retailer', () => {
  test('lists its catalog over linked pages', async () => {
    const first = await read()
    const second = await read('/new-arrivals?page=2')
    expect(first.html).toContain('rel="next"')
    expect(second.html).not.toContain('rel="next"')
    expect(new Set([...ids(first.html), ...ids(second.html)]).size).toBe(20)
    expect(shop.requests).toEqual(['/new-arrivals', '/new-arrivals?page=2'])
  })

  test('shows a new product and a stock change', async () => {
    shop.addProduct(buildProduct(21, { name: 'Tee <b>&' }))
    shop.setStock('P0001', 'C01', 'L', 'in')
    const { html } = await read()
    expect(ids(html)[0]).toBe('P0021')
    expect(html).toContain('Tee &#60;b&#62;&#38;')
    expect(html).toContain('data-variant="P0001-C01-L" data-stock="in"')
  })

  test.each<[Mode, number, string]>([
    ['error', 503, 'Try later'],
    ['rate-limited', 429, 'Too many requests'],
    ['forbidden', 403, 'Forbidden'],
    ['challenge', 200, 'robot'],
    ['malformed', 200, 'data-product=""'],
    ['empty', 200, 'data-total="0"'],
    ['other-country', 200, 'lang="de-DE"'],
    ['foreign-link', 200, 'elsewhere.example'],
    ['tracking-link', 200, 'utm_id'],
  ])('can fail as "%s"', async (mode, status, text) => {
    shop.setMode(mode)
    const result = await read()
    expect(result.status).toBe(status)
    expect(result.html).toContain(text)
    expect(result.headers.get('retry-after')).toBe(mode === 'rate-limited' ? '120' : null)
  })

  test('says when nothing changed', async () => {
    const etag = (await read()).headers.get('etag') ?? ''
    const again = async () =>
      (await fetch(`${shop.url}/new-arrivals`, { headers: { 'if-none-match': etag } })).status
    expect(await again()).toBe(304)
    shop.setStock('P0001', 'C01', 'L', 'in')
    expect(await again()).toBe(200)
  })

  test('can send a visitor to another site', async () => {
    shop.setMode('moved-away')
    const { status, headers } = await fetch(`${shop.url}/new-arrivals`, { redirect: 'manual' })
    expect([status, headers.get('location')]).toEqual([302, 'https://elsewhere.example/new-arrivals'])
  })

  test('can be too slow to wait for', async () => {
    shop.setMode('slow')
    await expect(fetch(`${shop.url}/new-arrivals`, { signal: AbortSignal.timeout(100) })).rejects.toThrow()
  })
})
