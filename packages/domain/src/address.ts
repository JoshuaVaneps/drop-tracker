import { z } from 'zod'
import { accept, refuse } from './result.js'
import type { Result } from './result.js'

// In every browser and in Node, but not in the language itself. Only what is used here is declared, so this package still
// cannot reach anything else of either.
declare class URL {
  constructor(text: string)
  static canParse(text: string): boolean
  readonly protocol: string
  readonly username: string
  readonly password: string
  readonly port: string
  readonly hostname: string
  readonly origin: string
  readonly pathname: string
  readonly href: string
  readonly searchParams: Iterable<[string, string]>
}

const MAX_LENGTH = 2_048

/** The address as a browser would open it. `https://shop.example@evil.example` reads as one site and opens another. */
function readHttps(text: string): Result<URL> {
  const url = URL.canParse(text) ? new URL(text) : undefined
  if (url?.protocol !== 'https:') return refuse('is not an https address')
  if (url.username || url.password) return refuse('has a user name or password in it')
  return accept(url)
}

function written({ href }: URL): Result<string> {
  return href.length > MAX_LENGTH ? refuse(`is longer than ${MAX_LENGTH} characters`) : accept(href)
}

/**
 * An https address, written as a browser would send it. Says nothing about whose site it is or whether it tracks a person:
 * a product's address goes through `canonicalAddress` first.
 */
export const httpsUrlSchema = z.string().transform((text, context) => {
  const url = readHttps(text)
  const address = url.ok ? written(url.value) : url
  if (address.ok) return address.value
  context.addIssue({ code: 'custom', message: address.reason })
  return z.NEVER
})

export interface AddressRules {
  /** Hosts this retailer's products live on, spelled out. A similar name or a subdomain does not count. */
  hosts: readonly string[]
  /** Query parameters that choose what is shown, such as `color`. All others are dropped. */
  keep?: readonly string[]
}

/** `%7e`, `%7E` and `~` mean the same, so they are written the same. */
const sameEscapes = (path: string): string =>
  path.replace(/%[\da-f]{2}/gi, (escape) => {
    const character = String.fromCharCode(Number.parseInt(escape.slice(1), 16))
    return /[\w.~-]/.test(character) ? character : escape.toUpperCase()
  })

/** A loop, because `/\/+$/` takes minutes on a long row of slashes that something follows. */
function withoutLastSlashes(path: string): string {
  let end = path.length
  while (path[end - 1] === '/') end--
  return path.slice(0, end)
}

/**
 * One address for one thing. Query parameters are dropped unless the retailer's reader says they matter: links in emails
 * carry codes that identify the person, and no list of such codes would ever be complete.
 */
export function canonicalAddress(text: string, { hosts, keep = [] }: AddressRules): Result<string> {
  const read = readHttps(text)
  if (!read.ok) return read
  const url = read.value
  if (url.port) return refuse('names a port')
  if (!hosts.includes(url.hostname)) return refuse("is not on one of the retailer's recorded hosts")
  const query = [...url.searchParams]
    .filter(([name]) => keep.includes(name))
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .sort()
    .join('&')
  const path = withoutLastSlashes(sameEscapes(url.pathname))
  return written(new URL(`${url.origin}${path}${query ? `?${query}` : ''}`))
}
