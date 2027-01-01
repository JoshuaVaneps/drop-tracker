import { z } from 'zod'
import { accept, refuse } from './result.js'
import type { Result } from './result.js'

// In every browser and in Node, but not in the language itself. Only what is used here is declared, so this package still
// cannot reach anything else of either.
declare class URL {
  constructor(text: string)
  readonly protocol: string
  readonly username: string
  readonly password: string
  readonly port: string
  readonly hostname: string
  readonly origin: string
  readonly pathname: string
  readonly searchParams: Iterable<[string, string]>
}

const MAX_LENGTH = 2_048

/** An https address. Anything else, such as a script link, never reaches a page or an alert. */
export const httpsUrlSchema = z.url({ protocol: /^https$/, error: 'is not an https address' }).max(MAX_LENGTH)

export interface AddressRules {
  /** Hosts this retailer's products live on, spelled out. A similar name or a subdomain does not count. */
  hosts: readonly string[]
  /** Query parameters that choose what is shown, such as `color`. All others are dropped. */
  keep?: readonly string[]
}

/**
 * One address for one thing. Query parameters are dropped unless the retailer's reader says they matter: links in emails
 * carry codes that identify the person, and no list of such codes would ever be complete.
 */
export function canonicalAddress(text: string, { hosts, keep = [] }: AddressRules): Result<string> {
  if (!httpsUrlSchema.safeParse(text).success) return refuse('is not an https address')
  const url = new URL(text)
  if (url.username || url.password) return refuse('has a user name or password in it')
  if (url.port) return refuse('names a port')
  if (!hosts.includes(url.hostname)) return refuse("is not on one of the retailer's recorded hosts")
  const query = [...url.searchParams]
    .filter(([name]) => keep.includes(name))
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .sort()
    .join('&')
  const path = url.pathname.replace(/\/+$/, '') || '/'
  return accept(`${url.origin}${path}${query ? `?${query}` : ''}`)
}
