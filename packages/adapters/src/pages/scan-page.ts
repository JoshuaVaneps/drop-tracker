import { setTimeout as wait } from 'node:timers/promises'
import { check, refuse, scanResultSchema } from '@drop-tracker/domain'
import type { Result, ScanResult } from '@drop-tracker/domain'
import { safeFetch } from '../safe-fetch.js'
import type { FetchProblem, Network, Validators } from '../safe-fetch.js'
import type { PageAdapter, ParsedPage } from './adapter.js'

/** Only `read` has anything to compare, so whatever else happens leaves what we know alone. */
export type PageOutcome =
  | {
      outcome: 'read'
      scan: ScanResult
      /** For the next scan. Missing when there were several pages: the first says nothing about the others. */
      validators?: Validators
    }
  /** The same page as last time. It is healthy, and not empty. */
  | { outcome: 'unchanged' }
  | { outcome: 'failed'; problem: FetchProblem; reason: string; retryAfterMs?: number }
  /** An answer that we do not trust. A person should look. */
  | { outcome: 'quarantined'; reason: string }
  | { outcome: 'not-approved' }

export interface ScanOptions {
  now: Date
  validators?: Validators | undefined
  /** The products of the last scan that was accepted. */
  lastProductIds?: readonly string[]
  signal?: AbortSignal
  timeoutMs?: number
  maxBytes?: number
  network?: Network
}

/** With fewer products than this, a few changes are no sign of anything. */
const ENOUGH_TO_JUDGE = 4

function parsed(adapter: PageAdapter, html: string): Result<ParsedPage> {
  try {
    return adapter.parse(html)
  } catch {
    return refuse('could not be read')
  }
}

/** Reads a retailer's listing, from its first page to observations that can be compared. */
export async function scanPage(
  adapter: PageAdapter,
  { now, validators, lastProductIds = [], signal, ...options }: ScanOptions,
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
      validators: visited.size === 0 ? validators : undefined,
    })
    if (page.status === 'unchanged') return { outcome: 'unchanged' }
    if (page.status === 'failed') {
      const { problem, reason, retryAfterMs } = page
      return { outcome: 'failed', problem, reason, ...(retryAfterMs !== undefined && { retryAfterMs }) }
    }
    const read = parsed(adapter, page.body)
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

  const result = check(scanResultSchema, {
    items,
    complete: false,
    parserVersion: adapter.parserVersion,
    fetchedAt: now.toISOString(),
    warnings: [],
  })
  if (!result.ok) return { outcome: 'quarantined', reason: result.reason }
  const scan = result.value

  const ids = new Set(scan.items.map(({ externalProductId }) => externalProductId))
  if (ids.size === 0) return { outcome: 'quarantined', reason: 'the listing is empty' }
  // A page that broke, or a retailer that changed its ids. The second would make everything look new.
  const stillThere = lastProductIds.filter((id) => ids.has(id)).length
  if (lastProductIds.length >= ENOUGH_TO_JUDGE && stillThere * 2 < lastProductIds.length)
    return { outcome: 'quarantined', reason: 'most products of the last scan are missing' }

  const entries = new Set(
    scan.items.map(({ externalProductId, externalColorId }) =>
      JSON.stringify([externalProductId, externalColorId]),
    ),
  )
  // The listing can change between two pages. Then one entry is shown twice or not at all, and the numbers do not agree.
  const isWhole = totals.size === 1 && totals.has(entries.size)
  if (address !== undefined) scan.warnings.push('the listing has more pages than we may read')
  else if (!isWhole) scan.warnings.push('the listing says it has another number of entries')
  else scan.complete = true
  return { outcome: 'read', scan, ...(visited.size === 1 && { validators: first }) }
}
