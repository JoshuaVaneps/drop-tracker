import { z } from 'zod'

// Zero-width and direction-changing characters. Emails use them to pad previews, and they can disguise a name.
const INVISIBLE = /[\u00AD\u200B\u2060\uFEFF\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu
const SPACE = /[\s\p{Cc}]+/gu

/** Text as a person would read it: no invisible characters, and one space where there were several. */
export const cleanText = (text: string): string => text.replace(INVISIBLE, '').replace(SPACE, ' ').trim()

/** Text to show, cleaned and then measured. */
export const textSchema = (maxLength: number) =>
  z.string().transform(cleanText).pipe(z.string().min(1, 'is empty').max(maxLength))

/** An id from a source. Kept exactly as it came: changing its case or spacing could make two things one. */
export const sourceIdSchema = z
  .string()
  .max(200)
  .refine((id) => id.trim() !== '', 'is empty')
  .refine((id) => id.isWellFormed(), 'has broken characters, so the page was decoded wrongly')

/** A short fixed name for a retailer, such as `example-outfitters`. */
export const slugSchema = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lower case letters and digits, joined by hyphens')

const EDGES =
  /^[\s.,:;!?…\p{Extended_Pictographic}\uFE0F\u200D]+|[\s.,:;!?…\p{Extended_Pictographic}\uFE0F\u200D]+$/gu

/**
 * For asking "is this the same name?" about two announcements, never for showing. Ignores case, spacing, and the
 * exclamation marks and emoji around a name. Everything inside it counts, because a wrong match hides an alert.
 */
export function comparableName(name: string): string {
  const plain = cleanText(name.normalize('NFKC')).toLowerCase()
  return plain.replace(EDGES, '') || plain
}
