import { createServer } from 'node:http'
import { createServer as createTcpServer } from 'node:net'
import type { IncomingMessage, RequestOptions, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkTo } from '@drop-tracker/testing'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { isPublicAddress, safeFetch } from './safe-fetch.js'
import type { FetchOptions } from './safe-fetch.js'

const PAGE = 'https://shop.example/new'
const site = { hosts: ['shop.example'], paths: ['/new', '/newer'], query: ['page'] }
const HTML = { 'content-type': 'text/html; charset=utf-8' }

let handle: (req: IncomingMessage, res: ServerResponse) => void
let asked: IncomingMessage[]
const server = createServer((req, res) => {
  asked.push(req)
  handle(req, res)
})
let url: string
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})
beforeEach(() => {
  asked = []
  handle = (_, res) => res.writeHead(200, HTML).end('<p>hello</p>')
})
const get = (address = PAGE, options: Partial<FetchOptions> = {}) =>
  safeFetch(address, { site, network: networkTo(url), ...options })
const answer =
  (status: number, headers: Record<string, string> = {}, body = '') =>
  (_: IncomingMessage, res: ServerResponse) => {
    res.writeHead(status, { ...HTML, ...headers }).end(body)
  }

describe('ARCH-3 only approved addresses are requested', () => {
  test.each([
    ['another host', 'https://elsewhere.example/new'],
    ['a subdomain', 'https://www.shop.example/new'],
    ['a name that only looks the same', 'https://shop.example.evil.example/new'],
    ['a host before an @', 'https://shop.example@evil.example/new'],
    ['a user name', 'https://me@shop.example/new'],
    ['another port', 'https://shop.example:8443/new'],
    ['no encryption', 'http://shop.example/new'],
    ['a file', 'file:///etc/passwd'],
    ['another path', 'https://shop.example/account'],
    ['a path below an approved one', 'https://shop.example/new/7'],
    ['a way out of an approved path', 'https://shop.example/new/../account'],
    ['another query', 'https://shop.example/new?page=1&user=7'],
    ['a number for a host', 'https://2130706433/new'],
    ['no address', 'new'],
  ])('not %s', async (_, address) => {
    expect(await get(address)).toMatchObject({ status: 'failed', problem: 'refused' })
    expect(asked).toHaveLength(0)
  })

  test('an approved page is read, and asked for honestly', async () => {
    expect(await get(`${PAGE}?page=2`)).toMatchObject({
      status: 'ok',
      body: '<p>hello</p>',
      address: `${PAGE}?page=2`,
    })
    const [request] = asked
    expect(request?.url).toBe('/new?page=2')
    expect(request?.headers['user-agent']).toMatch(/^DropTracker/)
    expect(request?.headers.cookie).toBeUndefined()
  })
})

describe('ARCH-3 a redirect is checked like any address', () => {
  test.each([
    ['another host', 'https://elsewhere.example/new'],
    ['a metadata address', 'http://169.254.169.254/latest/meta-data/'],
    ['the same address without encryption', 'http://shop.example/new'],
    ['another path', '/account'],
    ['nonsense', 'https://'],
  ])('to %s: refused', async (_, location) => {
    handle = answer(302, { location })
    expect(await get()).toMatchObject({
      problem: 'refused',
      reason: expect.stringMatching(/^redirected/) as string,
    })
    expect(asked).toHaveLength(1)
  })

  test('to an approved page: followed, with the name looked up again', async () => {
    handle = (req, res) => {
      if (req.url === '/new') answer(301, { location: '/newer' })(req, res)
      else answer(200, {}, 'moved')(req, res)
    }
    const names: string[] = []
    const network = networkTo(url)
    const resolve = (host: string) => {
      names.push(host)
      return network.resolve()
    }
    const result = await get(PAGE, { network: { ...network, resolve } })
    expect(result).toMatchObject({ body: 'moved', address: 'https://shop.example/newer' })
    expect(names).toEqual(['shop.example', 'shop.example'])
  })

  test('in a circle: stopped', async () => {
    handle = answer(302, { location: '/new' })
    expect(await get()).toMatchObject({ problem: 'unexpected', reason: 'too many redirects' })
    expect(asked).toHaveLength(4)
  })
})

describe('ARCH-3 only the public internet is reached', () => {
  test.each([
    ['this machine', '127.0.0.1'],
    ['this machine, as 0', '0.0.0.0'],
    ['a private network', '10.1.2.3'],
    ['a private network', '172.31.0.1'],
    ['a private network', '192.168.1.1'],
    ['a shared network', '100.64.0.1'],
    ['cloud metadata', '169.254.169.254'],
    ['everyone', '255.255.255.255'],
    ['this machine, IPv6', '::1'],
    ['a private network, IPv6', 'fd00::1'],
    ['cloud metadata, IPv6', 'fd00:ec2::254'],
    ['a local link, IPv6', 'fe80::1'],
    ['IPv4 inside IPv6', '::ffff:10.0.0.1'],
    ['IPv4 inside IPv6', '64:ff9b::a00:1'],
    ['a tunnel to a private network', '2002:a00:1::1'],
    ['no address', 'localhost'],
  ])('not %s (%s)', async (_, address) => {
    expect(isPublicAddress(address)).toBe(false)
    // One bad address among good ones is enough.
    const network = networkTo(url, ['93.184.215.14', address])
    expect(await get(PAGE, { network })).toMatchObject({ problem: 'refused' })
    expect(asked).toHaveLength(0)
  })

  test.each(['93.184.215.14', '8.8.8.8', '172.32.0.1', '2606:4700::1111', '2a00:1450:4001::200e'])(
    '%s is public',
    (address) => {
      expect(isPublicAddress(address)).toBe(true)
    },
  )

  test('a name without any address is refused', async () => {
    expect(await get(PAGE, { network: networkTo(url, []) })).toMatchObject({ problem: 'refused' })
  })

  test('the connection goes to the address that was checked, whatever the name gives later', async () => {
    let options: RequestOptions = {}
    const network = networkTo(url, ['93.184.215.14', '2606:4700::1111'])
    await get(PAGE, {
      network: {
        ...network,
        request(given, onResponse) {
          options = given
          return network.request(given, onResponse)
        },
      },
    })
    expect(options).toMatchObject({ protocol: 'https:', hostname: 'shop.example', agent: false })
    const found: unknown[] = []
    options.lookup?.('shop.example', {}, (...one) => found.push(one))
    options.lookup?.('shop.example', { all: true }, (...one) => found.push(one))
    expect(found).toEqual([
      [null, '93.184.215.14', 4],
      [
        null,
        [
          { address: '93.184.215.14', family: 4 },
          { address: '2606:4700::1111', family: 6 },
        ],
      ],
    ])
  })
})

describe('ARCH-3 an answer that is too much is cut off', () => {
  test('too large, by what it says', async () => {
    handle = answer(200, { 'content-length': '2000' }, 'x'.repeat(2_000))
    expect(await get(PAGE, { maxBytes: 1_999 })).toMatchObject({ problem: 'too-large' })
    expect(await get(PAGE, { maxBytes: 2_000 })).toMatchObject({ status: 'ok' })
  })

  test('too large, by what it says, is not waited for', async () => {
    handle = (_, res) => {
      res.writeHead(200, { ...HTML, 'content-length': '2000' }).flushHeaders()
    }
    expect(await get(PAGE, { maxBytes: 1_999, timeoutMs: 1_000 })).toMatchObject({ problem: 'too-large' })
  })

  test('too large, without saying so, and without an end', async () => {
    let sent = 0
    handle = (_, res) => {
      res.writeHead(200, HTML)
      const more = () => {
        while (!res.destroyed && res.write('x'.repeat(1_000))) sent += 1_000
      }
      res.on('drain', more)
      more()
    }
    expect(await get(PAGE, { maxBytes: 50_000 })).toMatchObject({ problem: 'too-large' })
    expect(sent).toBeLessThan(50_000_000)
  })

  test.each([
    ['never answers', () => undefined],
    [
      'answers a little at a time',
      (_: IncomingMessage, res: ServerResponse) => {
        res.writeHead(200, HTML)
        const drip = setInterval(() => res.write('x'), 20)
        res.on('close', () => {
          clearInterval(drip)
        })
      },
    ],
  ])('too slow: it %s', async (_, slow) => {
    handle = slow
    expect(await get(PAGE, { timeoutMs: 150 })).toMatchObject({ problem: 'timeout' })
  })

  test('too slow: the name is never found', async () => {
    const network = { ...networkTo(url), resolve: () => new Promise<string[]>(() => undefined) }
    expect(await get(PAGE, { network, timeoutMs: 50 })).toMatchObject({ problem: 'timeout' })
  })

  test('an answer that ends the connection without an error', async () => {
    const strange = createTcpServer((socket) => {
      socket.on('error', () => undefined)
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n')
    })
    await new Promise<void>((resolve) => strange.listen(0, '127.0.0.1', resolve))
    const network = networkTo(`http://127.0.0.1:${(strange.address() as AddressInfo).port}`)
    expect(await get(PAGE, { network, timeoutMs: 2_000 })).toMatchObject({ problem: 'unreachable' })
    strange.close()
  })

  test('a name that is found too late is not connected to', async () => {
    const network = networkTo(url)
    const late = { connections: 0 }
    const resolve = () => new Promise<readonly string[]>((done) => setTimeout(done, 100, ['93.184.215.14']))
    const request: typeof network.request = (...args) => {
      late.connections++
      return network.request(...args)
    }
    expect(await get(PAGE, { network: { resolve, request }, timeoutMs: 20 })).toMatchObject({
      problem: 'timeout',
    })
    await new Promise((done) => setTimeout(done, 150))
    expect(late.connections).toBe(0)
  })

  test('stopped by us, which is not the fault of the website', async () => {
    handle = () => undefined
    expect(await get(PAGE, { signal: AbortSignal.timeout(50) })).toMatchObject({ problem: 'stopped' })
    expect(await get(PAGE, { signal: AbortSignal.abort() })).toMatchObject({ problem: 'stopped' })
  })

  test.each([
    ['a download', { 'content-type': 'application/octet-stream' }],
    ['data', { 'content-type': 'application/json' }],
    ['another alphabet', { 'content-type': 'text/html; charset=shift_jis' }],
    ['something compressed', { 'content-encoding': 'gzip' }],
  ])('the wrong type: %s', async (_, headers) => {
    handle = answer(200, headers, 'x')
    expect(await get()).toMatchObject({ problem: 'wrong-type' })
  })

  test('cut short, or no connection at all', async () => {
    handle = (_, res) => {
      res.writeHead(200, { ...HTML, 'content-length': '100' }).write('only this')
      setTimeout(() => res.destroy(), 20)
    }
    expect(await get()).toMatchObject({ problem: 'unreachable' })
    const network = { ...networkTo(url), resolve: () => Promise.reject(new Error('ENOTFOUND')) }
    expect(await get(PAGE, { network })).toMatchObject({ problem: 'unreachable' })
  })
})

describe('SCN-15 what a server says when it does not give the page', () => {
  test.each([
    [429, 'rate-limited'],
    [401, 'forbidden'],
    [403, 'forbidden'],
    [451, 'forbidden'],
    [404, 'not-found'],
    [410, 'not-found'],
    [500, 'server-error'],
    [503, 'server-error'],
    [204, 'unexpected'],
    [304, 'unexpected'],
    [302, 'unexpected'],
  ])('%i is "%s", and is asked only once', async (status, problem) => {
    handle = answer(status)
    expect(await get()).toMatchObject({ status: 'failed', problem })
    expect(asked).toHaveLength(1)
  })

  test.each([
    ['120', 120_000],
    ['0', 0],
    ['999999999', 86_400_000],
    ['soon', undefined],
    ['-5', undefined],
    [new Date(0).toUTCString(), 0],
  ])('Retry-After: %s', async (header, expected) => {
    handle = answer(429, { 'retry-after': header })
    const result = await get()
    expect(result.status === 'failed' && result.retryAfterMs).toBe(expected)
  })

  test('Retry-After as a date', async () => {
    handle = answer(503, { 'retry-after': new Date(Date.now() + 60_000).toUTCString() })
    const result = await get()
    const wait = result.status === 'failed' ? result.retryAfterMs : undefined
    expect(wait).toBeGreaterThan(50_000)
    expect(wait).toBeLessThanOrEqual(60_000)
  })
})

describe('FE-01 asking whether a page changed', () => {
  const validators = { etag: '"a"', lastModified: 'Mon, 04 Jan 2027 15:00:00 GMT' }

  test('what the server gave is sent back, and "unchanged" is believed only then', async () => {
    handle = answer(200, { etag: '"a"', 'last-modified': validators.lastModified })
    expect(await get()).toMatchObject({ validators })
    handle = answer(304)
    expect(await get(PAGE, { validators })).toEqual({ status: 'unchanged' })
    expect(asked.at(-1)?.headers).toMatchObject({
      'if-none-match': '"a"',
      'if-modified-since': validators.lastModified,
    })
  })

  test('what another page gave is not kept for this one', async () => {
    handle = (req, res) => {
      if (req.url === '/new') answer(302, { location: '/newer' })(req, res)
      else answer(200, { etag: '"b"' })(req, res)
    }
    const result = await get()
    expect(result).toHaveProperty('validators', {})
  })

  test('it is not sent along to another page', async () => {
    handle = (req, res) => {
      if (req.url === '/new') answer(302, { location: '/newer' })(req, res)
      else answer(304)(req, res)
    }
    expect(await get(PAGE, { validators })).toMatchObject({ problem: 'unexpected' })
    expect(asked.at(-1)?.headers['if-none-match']).toBeUndefined()
  })
})
