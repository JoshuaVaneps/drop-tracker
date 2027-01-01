import { z } from 'zod'
import { availabilitySchema } from './contracts.js'

/** What an adapter reports from one page. Shapes come from section 7 of the plan. */

export const observedVariantSchema = z.object({
  externalVariantId: z.string().min(1),
  sizeLabel: z.string().optional(),
  availability: availabilitySchema,
  priceMinor: z.int().nonnegative().optional(),
  currency: z.string().length(3).optional(),
})

export const observationSchema = z.object({
  externalProductId: z.string().min(1),
  canonicalUrl: z.url(),
  name: z.string().min(1),
  category: z.string().optional(),
  externalColorId: z.string().optional(),
  color: z.string().optional(),
  imageUrl: z.url().optional(),
  variants: z.array(observedVariantSchema),
})
export type Observation = z.infer<typeof observationSchema>

/** `complete: false` means some of the listing is missing, so nothing may be concluded from absence. */
export const scanResultSchema = z.object({
  observations: z.array(observationSchema),
  complete: z.boolean(),
  parserVersion: z.string().min(1),
  fetchedAt: z.iso.datetime(),
  warnings: z.array(z.string()),
})
export type ScanResult = z.infer<typeof scanResultSchema>
