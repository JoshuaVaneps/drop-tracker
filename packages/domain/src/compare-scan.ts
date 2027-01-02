import type { Availability } from './contracts.js'
import type { Observation, ScanResult } from './observation.js'

/**
 * What changed on a retailer's page since we last looked? A false alert is worse than a late one here, so doubt is never news. What a
 * scan does not show says nothing at all: it is not sold out, and it is not gone (DATA-2).
 */

export interface KnownVariant {
  externalVariantId: string
  sizeLabel?: string | undefined
  /** The last confirmed state. Seeing it without learning its stock does not change it. */
  availability: Availability
  /** Goes up with each confirmed change of stock. */
  revision: number
  priceMinor?: number | undefined
  currency?: string | undefined
  lastObservedAt: string
  lastConfirmedAt?: string | undefined
}

export interface KnownColor {
  /** Null when the source gives its colors no id. */
  externalColorId: string | null
  label?: string | undefined
  imageUrl?: string | undefined
  firstSeenAt: string
  lastSeenAt: string
  variants: readonly KnownVariant[]
}

export interface KnownProduct {
  externalProductId: string
  canonicalUrl: string
  name: string
  category?: string | undefined
  firstSeenAt: string
  lastSeenAt: string
  /** Whether a complete scan of this source has listed it, so that we know which colors it has there. */
  isListedHere: boolean
  colors: readonly KnownColor[]
}

/** All we know of one retailer in one region, from every source, and how far this source is. */
export interface KnownCatalog {
  /** When the first complete scan of this source was made. Without one, nothing is news. */
  baselineAt?: string | undefined
  products: readonly KnownProduct[]
}

export type ProductEvent =
  | { type: 'NEW_PRODUCT'; externalProductId: string }
  | { type: 'NEW_COLORWAY'; externalProductId: string; externalColorId: string }
  | {
      type: 'RESTOCK'
      externalProductId: string
      externalColorId: string | null
      externalVariantId: string
      /** For `restockKey`. */
      revision: number
    }

export interface ScanSettings {
  /**
   * How long "out of stock" stays good evidence. After that, something may have happened that we did not see. Allow for two scans and
   * some delay, because exactly two intervals would be missed by a second.
   */
  outOfStockFreshMs: number
  /** False for a source that does not say reliably which sizes are in stock. Then nothing it says about stock is believed. */
  hasReliableStock: boolean
}

export interface ScanChange {
  /** What to remember from now on. */
  next: KnownCatalog
  events: ProductEvent[]
}

/** Compares one scan with what we know. `known` must be of the same retailer and region as the scan. */
export function compareScan(
  scan: ScanResult,
  known: KnownCatalog,
  { outOfStockFreshMs, hasReliableStock }: ScanSettings,
): ScanChange {
  const at = scan.fetchedAt
  const isAfter = (earlier: string) => Date.parse(at) > Date.parse(earlier)
  const mayTell = known.baselineAt !== undefined && isAfter(known.baselineAt)
  const events: ProductEvent[] = []

  /** What one size is now, and whether it came back. */
  function compareVariant(
    seen: Observation['variants'][number],
    was: KnownVariant | undefined,
  ): { variant: KnownVariant; isRestock: boolean } {
    // Read again, read late, or listed twice on the page.
    if (was && !isAfter(was.lastObservedAt)) return { variant: was, isRestock: false }
    const variant: KnownVariant = {
      availability: 'UNKNOWN',
      revision: 0,
      ...was,
      externalVariantId: seen.externalVariantId,
      sizeLabel: seen.sizeLabel ?? was?.sizeLabel,
      lastObservedAt: at,
      ...(seen.priceMinor !== undefined && { priceMinor: seen.priceMinor, currency: seen.currency }),
    }
    const isChange = variant.availability !== 'UNKNOWN' && variant.availability !== seen.availability
    const isConfirmed =
      scan.complete &&
      hasReliableStock &&
      seen.availability !== 'UNKNOWN' &&
      // A change that we may not tell is left for the source that may, or nobody would ever hear of it.
      (mayTell || !isChange)
    if (!isConfirmed) return { variant, isRestock: false }

    const isFresh =
      was?.lastConfirmedAt !== undefined &&
      Date.parse(at) - Date.parse(was.lastConfirmedAt) <= outOfStockFreshMs
    return {
      variant: {
        ...variant,
        availability: seen.availability,
        revision: variant.revision + (isChange ? 1 : 0),
        lastConfirmedAt: at,
      },
      isRestock: isChange && seen.availability === 'IN_STOCK' && isFresh,
    }
  }

  const before = new Map(known.products.map((product) => [product.externalProductId, product]))
  const products = new Map(before)
  // A page may list a product more than once, for example once for each color.
  for (const item of scan.items) {
    const { externalProductId } = item
    const externalColorId = item.externalColorId ?? null
    const earlier = before.get(externalProductId)
    const product = products.get(externalProductId)
    if (!product && mayTell) events.push({ type: 'NEW_PRODUCT', externalProductId })

    const colors = new Map((product?.colors ?? []).map((color) => [color.externalColorId, color]))
    const color = colors.get(externalColorId)
    // A source that only now gives ids to its colors shows us no new ones.
    const knowsItsColors =
      earlier?.isListedHere === true && earlier.colors.some((one) => one.externalColorId !== null)
    if (!color && externalColorId !== null && mayTell && knowsItsColors) {
      events.push({ type: 'NEW_COLORWAY', externalProductId, externalColorId })
    }

    const variants = new Map((color?.variants ?? []).map((variant) => [variant.externalVariantId, variant]))
    for (const seen of item.variants) {
      const { externalVariantId } = seen
      const { variant, isRestock } = compareVariant(seen, variants.get(externalVariantId))
      variants.set(externalVariantId, variant)
      if (isRestock) {
        const { revision } = variant
        events.push({ type: 'RESTOCK', externalProductId, externalColorId, externalVariantId, revision })
      }
    }

    if (externalColorId !== null || item.variants.length > 0) {
      const isNewer = !color || isAfter(color.lastSeenAt)
      colors.set(externalColorId, {
        externalColorId,
        label: (isNewer ? item.color : undefined) ?? color?.label,
        imageUrl: (isNewer ? item.imageUrl : undefined) ?? color?.imageUrl,
        firstSeenAt: color?.firstSeenAt ?? at,
        lastSeenAt: isNewer ? at : color.lastSeenAt,
        variants: [...variants.values()],
      })
    }
    const isNewer = !product || isAfter(product.lastSeenAt)
    products.set(externalProductId, {
      externalProductId,
      canonicalUrl: isNewer ? item.canonicalUrl : product.canonicalUrl,
      name: isNewer ? item.name : product.name,
      category: (isNewer ? item.category : undefined) ?? product?.category,
      firstSeenAt: product?.firstSeenAt ?? at,
      lastSeenAt: isNewer ? at : product.lastSeenAt,
      isListedHere: scan.complete || (product?.isListedHere ?? false),
      colors: [...colors.values()],
    })
  }

  // After an empty baseline everything would be news, so an empty page is none.
  const isBaseline = scan.complete && scan.items.length > 0
  return {
    next: { baselineAt: known.baselineAt ?? (isBaseline ? at : undefined), products: [...products.values()] },
    events,
  }
}
