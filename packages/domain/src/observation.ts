import { z } from 'zod'
import { httpsUrlSchema } from './address.js'
import { availabilitySchema } from './contracts.js'
import { currencySchema, priceMinorSchema } from './money.js'
import { readingSchema } from './result.js'
import { sourceIdSchema, textSchema } from './text.js'

/** What an adapter reports from one page. Shapes come from section 7 of the plan. */

export const observedVariantSchema = z
  .object({
    externalVariantId: sourceIdSchema,
    sizeLabel: textSchema(80).optional(),
    availability: availabilitySchema,
    priceMinor: priceMinorSchema.optional(),
    currency: currencySchema.optional(),
  })
  .refine((v) => (v.priceMinor === undefined) === (v.currency === undefined), {
    path: ['currency'],
    error: 'a price and its currency come together or not at all',
  })

export const observationSchema = z.object({
  externalProductId: sourceIdSchema,
  /** What `canonicalAddress` returned. Only the adapter knows its hosts, so this schema cannot check them. */
  canonicalUrl: httpsUrlSchema,
  name: textSchema(300),
  category: textSchema(80).optional(),
  externalColorId: sourceIdSchema.optional(),
  color: textSchema(80).optional(),
  imageUrl: httpsUrlSchema.optional(),
  variants: z
    .array(observedVariantSchema)
    .refine((all) => new Set(all.map((v) => v.externalVariantId)).size === all.length, {
      error: 'the same variant is listed twice, so its stock is not certain',
    }),
})
export type Observation = z.infer<typeof observationSchema>

/** A page may list a product twice. If the two disagree about stock, neither can be believed. */
function agreesWithItself(items: readonly Observation[]): boolean {
  const seen = new Map<string, string>()
  return items.every(({ externalProductId, externalColorId, variants }) =>
    variants.every(({ externalVariantId, availability }) => {
      const id = JSON.stringify([externalProductId, externalColorId ?? null, externalVariantId])
      const before = seen.get(id) ?? availability
      seen.set(id, availability)
      return before === availability
    }),
  )
}

export const scanResultSchema = readingSchema(observationSchema).refine(
  ({ items }) => agreesWithItself(items),
  {
    path: ['items'],
    error: 'the same variant has two different stock states, so its stock is not certain',
  },
)
export type ScanResult = z.infer<typeof scanResultSchema>
