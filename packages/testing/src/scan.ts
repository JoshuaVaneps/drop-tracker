/**
 * The shape of a scan, written out here for the same reason as in `announcement.ts`: the domain's own tests use these builders. The
 * compiler compares the two wherever a test hands one to the domain.
 */
type Stock = 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN'
interface InventedVariant {
  externalVariantId: string
  sizeLabel?: string | undefined
  availability: Stock
  priceMinor?: number | undefined
  currency?: 'USD' | undefined
}
interface InventedObservation {
  externalProductId: string
  canonicalUrl: string
  name: string
  category?: string | undefined
  externalColorId?: string | undefined
  color?: string | undefined
  imageUrl?: string | undefined
  variants: InventedVariant[]
}
interface InventedScan {
  items: InventedObservation[]
  complete: boolean
  parserVersion: string
  fetchedAt: string
  warnings: string[]
}

/** The sizes of a product by their stock, such as `{ M: 'IN_STOCK', L: 'OUT_OF_STOCK' }`. */
export const buildSizes = (sizes: Record<string, Stock>): InventedVariant[] =>
  Object.entries(sizes).map(([size, availability]) => ({
    externalVariantId: size,
    sizeLabel: size,
    availability,
    priceMinor: 3_995,
    currency: 'USD',
  }))

export const buildObservation = (changes: Partial<InventedObservation> = {}): InventedObservation => ({
  externalProductId: 'P1',
  canonicalUrl: `https://shop.example/products/${changes.externalProductId ?? 'P1'}`,
  name: 'Example Training Tee',
  externalColorId: 'C1',
  color: 'Slate',
  variants: buildSizes({ M: 'IN_STOCK' }),
  ...changes,
})

export const buildScan = (
  items: InventedObservation[],
  changes: Partial<Omit<InventedScan, 'items'>> = {},
): InventedScan => ({
  items,
  complete: true,
  parserVersion: '1',
  fetchedAt: '2027-01-04T15:00:00Z',
  warnings: [],
  ...changes,
})
