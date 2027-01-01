import { z } from 'zod'

// Characters that show nothing: padding in emails, direction changes that disguise a name, and halves of a broken emoji.
// The two that hold an emoji together stay, but only right after one.
const INVISIBLE =
  /(?!\u200D|\uFE0F)[\p{Default_Ignorable_Code_Point}\p{Cs}]|(?<!\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?)(?:\u200D|\uFE0F)/gu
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
  .refine(
    (id) => id.isWellFormed() && !/\p{Cc}/u.test(id),
    'has broken or control characters, so it was read wrongly',
  )

/** A short fixed name for a retailer, such as `example-outfitters`. */
export const slugSchema = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be lower case letters and digits, joined by hyphens')

const DECORATION = String.raw`[\s.,:;!?…\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\uFE0F\u200D]`
// A dot before a digit belongs to the number. The end is matched only from where the decoration starts, to stay fast.
const EDGES = new RegExp(`^(?:(?!\\.\\d)${DECORATION})+|(?<!${DECORATION})${DECORATION}+$`, 'gu')

/**
 * For asking "is this the same name?" about two announcements, never for showing. Ignores case, spacing, and the
 * punctuation, emoji and ™ signs around a name. Everything inside it counts, because a wrong match hides an alert.
 */
export function comparableName(name: string): string {
  const plain = cleanText(name).normalize('NFC').toLowerCase()
  return plain.replace(EDGES, '') || plain
}
