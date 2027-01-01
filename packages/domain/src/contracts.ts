import { z } from 'zod'

/** The REST contract both frontends and the API share. Shapes come from section 6 of the plan. */

export const eventTypeSchema = z.enum(['NEW_PRODUCT', 'NEW_COLORWAY', 'RESTOCK'])
export type EventType = z.infer<typeof eventTypeSchema>

/** UNKNOWN is an answer in its own right. It never means out of stock (DATA-2). */
export const availabilitySchema = z.enum(['IN_STOCK', 'OUT_OF_STOCK', 'UNKNOWN'])
export type Availability = z.infer<typeof availabilitySchema>

const filterSchema = z.array(z.string().trim().min(1).max(80)).max(50)

/** An empty filter list means every supported value. */
export const watchRuleInputSchema = z.strictObject({
  monitorId: z.uuid(),
  enabled: z.boolean(),
  eventTypes: z.array(eventTypeSchema).min(1).max(eventTypeSchema.options.length),
  categories: filterSchema,
  sizes: filterSchema,
  colors: filterSchema,
  channelId: z.uuid(),
})
export type WatchRuleInput = z.infer<typeof watchRuleInputSchema>

export const eventDtoSchema = z.object({
  id: z.uuid(),
  eventType: eventTypeSchema,
  retailer: z.string(),
  productName: z.string(),
  productUrl: z.url({ protocol: /^https$/ }),
  imageUrl: z.url({ protocol: /^https$/ }).optional(),
  detectedAt: z.iso.datetime(),
  color: z.string().optional(),
  size: z.string().optional(),
  availability: availabilitySchema.optional(),
  priceMinor: z.int().nonnegative().optional(),
  currency: z.string().length(3).optional(),
})
export type EventDto = z.infer<typeof eventDtoSchema>
