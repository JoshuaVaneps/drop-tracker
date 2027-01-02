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
  /** Whether a complete scan of this source has listed it under this id. */
  isListedHere: boolean
  variants: readonly KnownVariant[]
}

export interface KnownProduct {
  externalProductId: string
  canonicalUrl: string
  name: string
  category?: string | undefined
  firstSeenAt: string
  lastSeenAt: string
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
    const isNewer = !was || isAfter(was.lastObservedAt)
    const variant: KnownVariant = {
      externalVariantId: seen.externalVariantId,
      availability: 'UNKNOWN',
      revision: 0,
      lastObservedAt: at,
      ...was,
      ...(isNewer && {
        lastObservedAt: at,
        sizeLabel: seen.sizeLabel ?? was?.sizeLabel,
        ...(seen.priceMinor !== undefined && { priceMinor: seen.priceMinor, currency: seen.currency }),
      }),
    }
    const isChange = variant.availability !== 'UNKNOWN' && variant.availability !== seen.availability
    const isConfirmed =
      scan.complete &&
      hasReliableStock &&
      seen.availability !== 'UNKNOWN' &&
      // Against the last certain state, and not the last look: a look that learned nothing must not block one that did.
      (was?.lastConfirmedAt === undefined || isAfter(was.lastConfirmedAt)) &&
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
    const { externalProductId, externalColorId } = item
    const earlier = before.get(externalProductId)
    const product = products.get(externalProductId)
    // What a partial scan may not tell, it does not store either. The sources share what is known, so it would silence the others.
    if (!product) {
      if (mayTell) events.push({ type: 'NEW_PRODUCT', externalProductId })
      else if (!scan.complete) continue
    }

    const colors = new Map((product?.colors ?? []).map((color) => [color.externalColorId, color]))
    if (externalColorId !== undefined && !colors.has(externalColorId)) {
      // Only then is a color new, and not just new to this source.
      const knowsItsColors =
        earlier?.colors.some((one) => one.isListedHere && one.externalColorId !== null) === true &&
        isAfter(earlier.firstSeenAt)
      if (mayTell && knowsItsColors) events.push({ type: 'NEW_COLORWAY', externalProductId, externalColorId })
      else if (earlier && !scan.complete) continue
    }
    const colorOf = (id: string | null): KnownColor =>
      colors.get(id) ?? {
        externalColorId: id,
        firstSeenAt: at,
        lastSeenAt: at,
        isListedHere: false,
        variants: [],
      }

    for (const seen of item.variants) {
      const { externalVariantId } = seen
      // Without the id of its color, a size may be one that we know under an id, or the same size of another color. Nobody can tell, so
      // it proves nothing.
      const isAmbiguous =
        externalColorId === undefined &&
        [...colors.values()].some(
          (one) => one.externalColorId !== null && findVariant(one, externalVariantId),
        )
      if (isAmbiguous) continue
      const color = colorOf(externalColorId ?? null)
      const was = findVariant(color, externalVariantId)
      const { variant, isRestock } = compareVariant(seen, was)
      const variants = was
        ? color.variants.map((one) => (one === was ? variant : one))
        : [...color.variants, variant]
      colors.set(color.externalColorId, { ...color, variants })
      if (isRestock) {
        events.push({
          type: 'RESTOCK',
          externalProductId,
          externalColorId: color.externalColorId,
          externalVariantId,
          revision: variant.revision,
        })
      }
    }

    const ownId = externalColorId ?? null
    if (ownId !== null || colors.has(ownId)) {
      const color = colorOf(ownId)
      const isNewer = Date.parse(at) >= Date.parse(color.lastSeenAt)
      colors.set(ownId, {
        ...color,
        label: (isNewer ? item.color : undefined) ?? color.label,
        imageUrl: (isNewer ? item.imageUrl : undefined) ?? color.imageUrl,
        lastSeenAt: isNewer ? at : color.lastSeenAt,
        isListedHere: scan.complete || color.isListedHere,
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

const findVariant = (color: KnownColor, externalVariantId: string): KnownVariant | undefined =>
  color.variants.find((one) => one.externalVariantId === externalVariantId)
