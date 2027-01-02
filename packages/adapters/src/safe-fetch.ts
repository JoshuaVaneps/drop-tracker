import { lookup } from 'node:dns/promises'
import type { ClientRequest, IncomingMessage, RequestOptions } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { accept, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'

/**
 * The only way to a retailer's website (ARCH-3). It asks for approved pages and for nothing else, whatever a page or a redirect says,
 * and it never asks twice: when to try again is decided by `nextAttempt`.
 */

/** What may be asked of one website, all of it spelled out. */
export interface Site {
  hosts: readonly string[]
  paths: readonly string[]
  /** Names that may follow the `?`, such as `page`. */
  query?: readonly string[]
}

/** What a server gave us to ask "has it changed?" with. */
export interface Validators {
  etag?: string | undefined
  lastModified?: string | undefined
}

export type FetchProblem =
  /** An address that is not approved, or not on the public internet. Nothing was sent to it. */
  | 'refused'
  | 'rate-limited'
  | 'forbidden'
  | 'not-found'
  | 'server-error'
  | 'unreachable'
  | 'timeout'
  | 'too-large'
  | 'wrong-type'
  | 'unexpected'
  /** We stopped it ourselves. */
  | 'stopped'

export type FetchResult =
  | { status: 'ok'; body: string; address: string; validators: Validators }
  | { status: 'unchanged' }
  | { status: 'failed'; problem: FetchProblem; reason: string; retryAfterMs?: number }

/** How to reach the network. Tests give their own, so the real one needs no switch that allows local addresses. */
export interface Network {
  resolve(host: string): Promise<readonly string[]>
  request(options: RequestOptions, onResponse: (response: IncomingMessage) => void): ClientRequest
}
const internet: Network = {
  resolve: async (host) => (await lookup(host, { all: true })).map(({ address }) => address),
  request: (options, onResponse) => httpsRequest(options, onResponse),
}

export interface FetchOptions {
  site: Site
  validators?: Validators | undefined
  signal?: AbortSignal | undefined
  /** For everything together: redirects, waiting and reading. */
  timeoutMs?: number
  maxBytes?: number
  network?: Network | undefined
}

const MAX_REDIRECTS = 3
const MAX_RETRY_AFTER_MS = 24 * 3_600_000
/** Says honestly that this is a program. */
const USER_AGENT = 'DropTracker/1.0 (personal new-arrivals reader)'

const notPublic = new BlockList()
for (const [network, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  notPublic.addSubnet(network, bits, 'ipv4')
}
// Inside the public range of IPv6: tunnels to IPv4 addresses, and ranges for special use and for documentation.
for (const [network, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  notPublic.addSubnet(network, bits, 'ipv6')
}
const publicV6 = new BlockList()
publicV6.addSubnet('2000::', 3, 'ipv6')

/** Whether an address is on the public internet, and not this machine, this network or a cloud's metadata service. */
export function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !notPublic.check(address, 'ipv4')
    case 6:
      return publicV6.check(address, 'ipv6') && !notPublic.check(address, 'ipv6')
    default:
      return false
  }
}

function approved(address: string, { hosts, paths, query = [] }: Site): Result<URL> {
  const url = URL.canParse(address) ? new URL(address) : undefined
  if (url?.protocol !== 'https:') return refuse('not an https address')
  if (url.username || url.password || url.port) return refuse('an address with a user name or a port')
  if (!hosts.includes(url.hostname)) return refuse('a host that is not approved')
  if (!paths.includes(url.pathname)) return refuse('a path that is not approved')
  if ([...url.searchParams.keys()].some((name) => !query.includes(name)))
    return refuse('a query that is not approved')
  return accept(url)
}

const failed = (problem: FetchProblem, reason: string, retryAfterMs?: number): FetchResult => ({
  status: 'failed',
  problem,
  reason,
  ...(retryAfterMs !== undefined && { retryAfterMs }),
})

/** Seconds or a date. Anything else is no answer, and nobody gets to stop us for longer than a day. */
function retryAfter(value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const isDate = /^[a-z]{3}, /i.test(value)
  const ms = /^\d{1,9}$/.test(value) ? Number(value) * 1_000 : isDate ? Date.parse(value) - Date.now() : NaN
  return Number.isNaN(ms) ? undefined : Math.min(Math.max(ms, 0), MAX_RETRY_AFTER_MS)
}

function problemOf({ statusCode = 0, headers }: IncomingMessage): FetchResult {
  const wait = retryAfter(headers['retry-after'])
  const reason = `the server answered ${statusCode}`
  if (statusCode === 429) return failed('rate-limited', reason, wait)
  if (statusCode === 401 || statusCode === 403 || statusCode === 451) return failed('forbidden', reason)
  if (statusCode === 404 || statusCode === 410) return failed('not-found', reason)
  if (statusCode >= 500) return failed('server-error', reason, wait)
  return failed('unexpected', reason)
}

/** Only plain HTML in UTF-8. We ask for no compression, so that a small answer cannot grow into a huge one. */
function isReadable({ headers }: IncomingMessage): boolean {
  const [type = '', ...settings] = (headers['content-type'] ?? '').toLowerCase().split(';')
  const charset = settings.map((one) => one.trim()).find((one) => one.startsWith('charset='))
  return (
    type.trim() === 'text/html' &&
    (charset === undefined || /^charset="?utf-8"?$/.test(charset)) &&
    (headers['content-encoding'] ?? 'identity') === 'identity'
  )
}

async function bodyOf(response: IncomingMessage, maxBytes: number): Promise<Buffer | undefined> {
  if (Number(response.headers['content-length'] ?? 0) > maxBytes) return undefined
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > maxBytes) return undefined
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function ask(
  url: URL,
  { network, validators, stop }: { network: Network; validators: Validators; stop: AbortSignal },
): Promise<IncomingMessage | undefined> {
  const addresses = await network.resolve(url.hostname)
  // Looking up a name cannot be stopped, so it may have ended too late.
  stop.throwIfAborted()
  const [address] = addresses
  if (address === undefined || !addresses.every(isPublicAddress)) return undefined

  return new Promise((resolve, reject) => {
    const request = network.request(
      {
        protocol: 'https:',
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'GET',
        // A connection of its own, to an address that was just checked. Asking for the name again could give another one.
        agent: false,
        lookup: (_, options, callback) => {
          if (options.all)
            callback(
              null,
              addresses.map((one) => ({ address: one, family: isIP(one) })),
            )
          else callback(null, address, isIP(address))
        },
        signal: stop,
        headers: {
          accept: 'text/html',
          'accept-encoding': 'identity',
          'user-agent': USER_AGENT,
          ...(validators.etag !== undefined && { 'if-none-match': validators.etag }),
          ...(validators.lastModified !== undefined && { 'if-modified-since': validators.lastModified }),
        },
      },
      resolve,
    )
    request.on('error', reject)
    // Some answers, such as 101, end the connection without an error. After an answer this does nothing.
    request.on('close', () => {
      reject(new Error('closed without an answer'))
    })
    request.end()
  })
}

/** Waits for something that may never end, until we stop. */
function unlessStopped<T>(stop: AbortSignal, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    stop.addEventListener(
      'abort',
      () => {
        reject(new Error('stopped'))
      },
      { once: true },
    )
    work.then(resolve, reject)
  })
}

/** Reads one page. Whatever a server does, or does not do, is an answer and never an error that is thrown. */
export async function safeFetch(
  address: string,
  {
    site,
    validators = {},
    signal,
    timeoutMs = 20_000,
    maxBytes = 5_000_000,
    network = internet,
  }: FetchOptions,
): Promise<FetchResult> {
  const deadline = AbortSignal.timeout(timeoutMs)
  const stop = signal ? AbortSignal.any([signal, deadline]) : deadline
  const read = async (): Promise<FetchResult> => {
    let next = address
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = approved(next, site)
      if (!url.ok) return failed('refused', `${hop > 0 ? 'redirected to ' : ''}${url.reason}`)
      // They belong to the address we asked for, and not to where it sends us.
      const sent = hop === 0 ? validators : {}
      const response = await ask(url.value, { network, validators: sent, stop })
      if (!response) return failed('refused', 'the host is not on the public internet')
      try {
        const { statusCode, headers } = response
        if (statusCode === 304 && (sent.etag ?? sent.lastModified) !== undefined)
          return { status: 'unchanged' }
        if ([301, 302, 303, 307, 308].includes(statusCode ?? 0) && headers.location !== undefined) {
          if (!URL.canParse(headers.location, url.value.href))
            return failed('refused', 'redirected to no address')
          next = new URL(headers.location, url.value).href
          continue
        }
        if (statusCode !== 200) return problemOf(response)
        if (!isReadable(response)) return failed('wrong-type', 'the answer is not plain HTML in UTF-8')
        const body = await bodyOf(response, maxBytes)
        if (!body) return failed('too-large', `the page is larger than ${maxBytes} bytes`)
        return {
          status: 'ok',
          body: body.toString('utf8'),
          address: url.value.href,
          validators: hop === 0 ? { etag: headers.etag, lastModified: headers['last-modified'] } : {},
        }
      } finally {
        response.destroy()
      }
    }
    return failed('unexpected', 'too many redirects')
  }
  try {
    stop.throwIfAborted()
    return await unlessStopped(stop, read())
  } catch {
    if (signal?.aborted) return failed('stopped', 'we stopped it')
    if (deadline.aborted) return failed('timeout', `no full answer within ${timeoutMs} ms`)
    return failed('unreachable', 'the connection failed')
  }
}
