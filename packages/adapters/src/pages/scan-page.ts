import { setTimeout as wait } from 'node:timers/promises'
import { check, refuse, scanResultSchema } from '@drop-tracker/domain'
import type { Result, ScanResult } from '@drop-tracker/domain'
import { safeFetch } from '../safe-fetch.js'
import type { FetchProblem, Network, Validators } from '../safe-fetch.js'
import type { PageAdapter } from './adapter.js'

/** They belong to one parser. A new one has to see the page again, or its corrections would wait for the shop to change something. */
export interface PageValidators extends Validators {
  parserVersion: string
}

/** Only `read` has anything to compare, so whatever else happens leaves what we know alone. */
export type PageOutcome =
  | {
      outcome: 'read'
      scan: ScanResult
      /** What was listed, one text for each color of each product. Keep it for `lastEntries` of the next scan. */
      entries: string[]
      /** For the next scan. Missing when there were several pages, because the first says nothing about the others, and when it was not the whole listing. */
      validators?: PageValidators
    }
  /** The same page as last time. It is healthy, and not empty. */
  | { outcome: 'unchanged' }
  | { outcome: 'failed'; problem: FetchProblem; reason: string; retryAfterMs?: number }
  /** An answer that we do not trust. A person should look. */
  | { outcome: 'quarantined'; reason: string }
  | { outcome: 'not-approved' }

export interface ScanOptions {
  now: Date
  validators?: PageValidators | undefined
  /** The `entries` of the last scan that was accepted. */
  lastEntries?: readonly string[]
  signal?: AbortSignal
  timeoutMs?: number
  maxBytes?: number
  network?: Network
}

/** With fewer entries than this, a few changes are no sign of anything. */
const ENOUGH_TO_JUDGE = 4

/** Whatever a page makes of our code, it is a refusal and not an error. A page with very many mistakes can even be too much for `check`. */
function attempt<T>(read: () => Result<T>): Result<T> {
  try {
    return read()
  } catch {
    return refuse('could not be read')
  }
}

function areMostlyGone(last: ReadonlySet<string>, now: ReadonlySet<string>): boolean {
  const stillThere = [...last].filter((one) => now.has(one)).length
  return last.size > 0 && (stillThere === 0 || (last.size >= ENOUGH_TO_JUDGE && stillThere * 2 < last.size))
}

const entryOf = (product: string, color: string | null | undefined) => JSON.stringify([product, color])
const productOf = (entry: string) => (JSON.parse(entry) as [string, string | null])[0]

/** Reads a retailer's listing, from its first page to observations that can be compared. */
export async function scanPage(
  adapter: PageAdapter,
  { now, validators, lastEntries = [], signal, ...options }: ScanOptions,
): Promise<PageOutcome> {
  if (adapter.approvedOn === undefined) return { outcome: 'not-approved' }

  const items: unknown[] = []
  const totals = new Set<number>()
  const visited = new Set<string>()
  let address: string | undefined = adapter.address
  let first: Validators = {}
  while (address !== undefined && visited.size < adapter.maxPages && !visited.has(address)) {
    if (visited.size > 0) {
      try {
        await wait(adapter.pauseMs, undefined, { signal })
      } catch {
        return { outcome: 'failed', problem: 'stopped', reason: 'we stopped it' }
      }
    }
    const page = await safeFetch(address, {
      ...options,
      site: adapter.site,
      signal,
      validators:
        visited.size === 0 && validators?.parserVersion === adapter.parserVersion ? validators : undefined,
    })
    if (page.status === 'unchanged') return { outcome: 'unchanged' }
    if (page.status === 'failed') {
      const { problem, reason, retryAfterMs } = page
      return { outcome: 'failed', problem, reason, ...(retryAfterMs !== undefined && { retryAfterMs }) }
    }
    const read = attempt(() => adapter.parse(page.body))
    if (!read.ok) return { outcome: 'quarantined', reason: read.reason }
    if (visited.size === 0) first = page.validators
    visited.add(address)
    items.push(...read.value.items)
    totals.add(read.value.total)
    const { next } = read.value
    if (next !== undefined && !URL.canParse(next, page.address))
      return { outcome: 'quarantined', reason: 'the next page has no address' }
    address = next === undefined ? undefined : new URL(next, page.address).href
  }

  const result = attempt(() =>
    check(scanResultSchema, {
      items,
      complete: false,
      parserVersion: adapter.parserVersion,
      fetchedAt: now.toISOString(),
      warnings: [],
    }),
  )
  if (!result.ok) return { outcome: 'quarantined', reason: result.reason }
  const scan = result.value

  if (
    scan.items.some((item) =>
      item.variants.some((one) => (one.currency ?? adapter.currency) !== adapter.currency),
    )
  )
    return { outcome: 'quarantined', reason: 'a price is in another currency' }

  const entries = new Set(
    scan.items.map(({ externalProductId, externalColorId }) => entryOf(externalProductId, externalColorId)),
  )
  if (entries.size < adapter.minEntries)
    return { outcome: 'quarantined', reason: 'the listing is empty, or nearly' }
  // A page that broke, or a retailer that changed its ids. The second would make everything look new. Colors are judged only for the
  // products that are still there: else one product with many colors would count for many products when it leaves.
  const products = new Set([...entries].map(productOf))
  const colors = lastEntries.filter((entry) => products.has(productOf(entry)))
  if (areMostlyGone(new Set(lastEntries.map(productOf)), products))
    return { outcome: 'quarantined', reason: 'most products of the last scan are missing' }
  if (colors.length > 1 && areMostlyGone(new Set(colors), entries))
    return { outcome: 'quarantined', reason: 'most colors of the last scan are missing' }

  // The listing can change between two pages. Mostly the numbers do not agree then. They do when one entry left and another came.
  const isWhole = totals.size === 1 && totals.has(entries.size)
  if (address !== undefined)
    scan.warnings.push(
      visited.has(address) ? 'the pages lead in a circle' : 'the listing has more pages than we may read',
    )
  else if (!isWhole) scan.warnings.push('the listing says it has another number of entries')
  else scan.complete = true
  return {
    outcome: 'read',
    scan,
    entries: [...entries],
    // Without them the next scan reads everything again, and does not take a listing that was cut off for a healthy one.
    ...(visited.size === 1 &&
      scan.complete && { validators: { ...first, parserVersion: adapter.parserVersion } }),
  }
}
