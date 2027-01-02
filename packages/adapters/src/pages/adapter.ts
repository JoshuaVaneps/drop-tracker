import type { Currency, Result } from '@drop-tracker/domain'
import type { Site } from '../safe-fetch.js'

/** What is special about one retailer's listing. Fetching, paging and doubt are shared, in `scanPage`. */
export interface PageAdapter {
  retailer: string
  region: string
  /** The only one its prices may have. Another one means that we were shown another country's shop. */
  currency: Currency
  /** The day in `docs/sources/<slug>.md`. Without one, nothing is ever requested (SRC-1). */
  approvedOn: string | undefined
  /** Changes when the same page may be read differently. */
  parserVersion: string
  /** The first page of the listing. */
  address: string
  site: Site
  /** A healthy listing never has fewer entries than this, so fewer are not believed. */
  minEntries: number
  /**
   * From the approval. A longer listing is read up to here and is not complete, so `compareScan` never tells a restock from it, and tells
   * nothing at all before the first complete scan.
   */
  maxPages: number
  /** How long to wait before asking for the next page. */
  pauseMs: number
  /** For `compareScan`: whether the page says reliably which sizes are in stock. */
  hasReliableStock: boolean
  /**
   * Reads one page, or says why it is not the page we know. In doubt it refuses: a challenge page, another language or an unknown word
   * for stock must not become products. It may throw, which counts as a refusal too.
   */
  parse(html: string): Result<ParsedPage>
}

export interface ParsedPage {
  /** Checked against `observationSchema` afterwards. */
  items: unknown[]
  /** How many entries the whole listing has, as the page itself says. */
  total: number
  /** Where the next page is, as written on this one. */
  next: string | undefined
}
