import { z } from 'zod'

/** The REST contract both frontends and the API share. Shapes come from section 6 of the plan. */

/** What a website shows us about a product. */
export const productEventTypeSchema = z.enum(['NEW_PRODUCT', 'NEW_COLORWAY', 'RESTOCK'])
/** What a retailer says in an email. It is never evidence of stock (ADR 0010). */
export const announcementEventTypeSchema = z.enum(['DROP_ANNOUNCED', 'RESTOCK_ANNOUNCED', 'SALE_ANNOUNCED'])
export type AnnouncementEventType = z.infer<typeof announcementEventTypeSchema>

export const eventTypeSchema = z.enum([
  ...productEventTypeSchema.options,
  ...announcementEventTypeSchema.options,
])
export type EventType = z.infer<typeof eventTypeSchema>

/** UNKNOWN is an answer in its own right. It never means out of stock (DATA-2). */
export const availabilitySchema = z.enum(['IN_STOCK', 'OUT_OF_STOCK', 'UNKNOWN'])
export type Availability = z.infer<typeof availabilitySchema>

const filterSchema = z.array(z.string().trim().min(1).max(80)).max(50)

/**
 * An empty filter list means every supported value. A rule watches one retailer, by email and website alike, or only one
 * monitored page.
 */
export const watchRuleInputSchema = z
  .strictObject({
    retailerId: z.uuid().optional(),
    monitorId: z.uuid().optional(),
    enabled: z.boolean(),
    eventTypes: z.array(eventTypeSchema).min(1).max(eventTypeSchema.options.length),
    categories: filterSchema,
    sizes: filterSchema,
    colors: filterSchema,
    channelId: z.uuid(),
  })
  .refine(({ retailerId, monitorId }) => (retailerId === undefined) !== (monitorId === undefined), {
    path: ['retailerId'],
    error: 'a rule names either a retailer or a monitored page',
  })
export type WatchRuleInput = z.infer<typeof watchRuleInputSchema>

/** A product event. P5 adds the shape of an announcement beside it. */
export const eventDtoSchema = z.object({
  id: z.uuid(),
  eventType: productEventTypeSchema,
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
