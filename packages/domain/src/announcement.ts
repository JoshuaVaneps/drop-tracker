import { z } from 'zod'
import { httpsUrlSchema } from './address.js'
import { readingSchema } from './result.js'
import { slugSchema, textSchema } from './text.js'

/** What a retailer says in an email. It is never evidence of stock, so there is no field for it (ADR 0010). */

export const announcementKindSchema = z.enum(['DROP', 'RESTOCK', 'SALE'])
export type AnnouncementKind = z.infer<typeof announcementKindSchema>

const words = textSchema(200)

/**
 * When it happens, and how exactly we know. Each kind has only the fields it can honestly fill: a day has no time, and an unknown
 * date has no date. `words` is what the email said, so a person can judge.
 */
export const releaseSchema = z.discriminatedUnion('precision', [
  z.strictObject({
    precision: z.literal('time'),
    at: z.iso.datetime({ error: 'must be an exact time in UTC, ending in Z' }),
    words,
  }),
  z.strictObject({
    precision: z.literal('day'),
    on: z.iso.date({ error: 'must be a day such as 2027-01-08, without a time' }),
    words,
  }),
  z.strictObject({ precision: z.literal('unknown'), words: words.optional() }),
])
export type Release = z.infer<typeof releaseSchema>

export const announcementSchema = z.strictObject({
  kind: announcementKindSchema,
  retailer: slugSchema,
  name: textSchema(200),
  release: releaseSchema,
  /** When the email arrived. */
  announcedAt: z.iso.datetime(),
  /** Only when the email itself names the product's own address. */
  productUrl: httpsUrlSchema.optional(),
})
export type Announcement = z.infer<typeof announcementSchema>

export const mailResultSchema = readingSchema(announcementSchema)
export type MailResult = z.infer<typeof mailResultSchema>
