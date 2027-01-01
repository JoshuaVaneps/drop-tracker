import { createServer } from 'node:http'
import type { ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

// STUB(S01) A retailer that exists only on this machine. Tests change its catalog and make it fail on demand.

export type Stock = 'in' | 'out' | 'unknown'
export interface FakeProduct {
  id: string
  name: string
  colorId: string
  color: string
  priceMinor: number
  sizes: Record<string, Stock>
}
/** How the site behaves: normally, or in one of the ways section 12 of the plan says it can fail. */
export type Mode =
  'ok' | 'error' | 'rate-limited' | 'forbidden' | 'challenge' | 'malformed' | 'empty' | 'slow'

export interface FakeRetailer {
  readonly url: string
  /** Paths requested so far, so a test can prove how often the site was contacted. */
  readonly requests: readonly string[]
  setCatalog(products: readonly FakeProduct[]): void
  addProduct(product: FakeProduct): void
  setStock(productId: string, colorId: string, size: string, stock: Stock): void
  setMode(mode: Mode): void
  close(): Promise<void>
}

const PAGE_SIZE = 12

export function buildProduct(n: number, changes: Partial<FakeProduct> = {}): FakeProduct {
  return {
    id: `P${String(n).padStart(4, '0')}`,
    name: `Example Item ${n}`,
    colorId: 'C01',
    color: 'Slate',
    priceMinor: 3_995,
    sizes: { S: 'in', M: 'in', L: 'out' },
    ...changes,
  }
}

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const card = (p: FakeProduct): string => {
  const sizes = Object.entries(p.sizes)
    .map(
      ([size, stock]) =>
        `<li data-variant="${p.id}-${p.colorId}-${size}" data-stock="${stock}">${escapeHtml(size)}</li>`,
    )
    .join('')
  return `<article data-product="${p.id}" data-color="${p.colorId}"><h2><a href="/p/${p.id}?color=${p.colorId}">${escapeHtml(p.name)}</a></h2><p class="color">${escapeHtml(p.color)}</p><p class="price" data-minor="${p.priceMinor}" data-currency="USD">$${(p.priceMinor / 100).toFixed(2)}</p><ul>${sizes}</ul></article>`
}

const page = (body: string): string =>
  `<!doctype html><html lang="en-US"><head><title>New arrivals | Example Outfitters</title></head><body>${body}</body></html>`

function listing(products: readonly FakeProduct[], pageNumber: number): string {
  const pages = Math.max(1, Math.ceil(products.length / PAGE_SIZE))
  const shown = products.slice((pageNumber - 1) * PAGE_SIZE, pageNumber * PAGE_SIZE)
  const next = pageNumber < pages ? `<a rel="next" href="/new-arrivals?page=${pageNumber + 1}">Next</a>` : ''
  return page(`<main data-total="${products.length}">${shown.map(card).join('')}${next}</main>`)
}

/** `slowMs` is how long "slow" waits, so a timeout test can stay short. */
export async function startFakeRetailer({ port = 0, slowMs = 30_000 } = {}): Promise<FakeRetailer> {
  let products: FakeProduct[] = []
  let mode: Mode = 'ok'
  const requests: string[] = []

  const send = (res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers }).end(body)
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://fake.invalid')
    requests.push(url.pathname + url.search)
    if (url.pathname !== '/new-arrivals') {
      send(res, 404, page('<p>Not found</p>'))
      return
    }
    const normal = () => {
      send(res, 200, listing(products, Math.max(1, Number(url.searchParams.get('page')) || 1)))
    }
    switch (mode) {
      case 'ok':
        normal()
        break
      case 'error':
        send(res, 503, page('<p>Try later</p>'))
        break
      case 'rate-limited':
        send(res, 429, page('<p>Too many requests</p>'), { 'retry-after': '120' })
        break
      case 'forbidden':
        send(res, 403, page('<p>Forbidden</p>'))
        break
      case 'challenge':
        send(res, 200, page('<h1>Are you a robot?</h1><form action="/verify"></form>'))
        break
      case 'malformed':
        send(res, 200, '<main data-total="3"><article data-product=""><h2>')
        break
      case 'empty':
        send(res, 200, listing([], 1))
        break
      case 'slow':
        setTimeout(normal, slowMs).unref()
        break
    }
  })
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    setCatalog(next) {
      products = next.map((p) => ({ ...p, sizes: { ...p.sizes } }))
    },
    addProduct(product) {
      products = [{ ...product, sizes: { ...product.sizes } }, ...products]
    },
    setStock(productId, colorId, size, stock) {
      const product = products.find((p) => p.id === productId && p.colorId === colorId)
      if (!product) throw new Error(`The fake retailer has no ${productId} in ${colorId}`)
      product.sizes[size] = stock
    },
    setMode(next) {
      mode = next
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve()
        })
        server.closeAllConnections()
      }),
  }
}
