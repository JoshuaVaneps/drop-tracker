import { z } from 'zod'

/** An answer, or a reason a person can act on. Bad retailer data is expected, so it is a value and not an exception. */
export type Result<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string }

export const accept = <T>(value: T): Result<T> => ({ ok: true, value })
export const refuse = (reason: string): Result<never> => ({ ok: false, reason })

const REASONS_SHOWN = 5

/**
 * Checks outside data against a schema. The reason names each of our fields and what is wrong with it. It never repeats the data,
 * not even the name of a field that should not be there, because that name came from outside too.
 */
export function check<S extends z.ZodType>(schema: S, input: unknown): Result<z.output<S>> {
  const result = schema.safeParse(input)
  if (result.success) return accept(result.data)
  const { issues } = result.error
  const shown = issues.slice(0, REASONS_SHOWN).map(({ code, path, message }) => {
    const problem = code === 'unrecognized_keys' ? 'has a field that does not belong here' : message
    const field = path.map((part) => (typeof part === 'number' ? `[${part}]` : `.${String(part)}`)).join('')
    return field ? `${field.replace(/^\./, '')}: ${problem}` : problem
  })
  const more = issues.length - shown.length
  return refuse([...shown, ...(more > 0 ? [`and ${more} more`] : [])].join('; '))
}

/**
 * What any source returns from one reading: products from a page, announcements from an email. `complete: false` means
 * something is missing, so nothing may be concluded from what is absent (DATA-2).
 */
export const readingSchema = <S extends z.ZodType>(item: S) =>
  z.object({
    items: z.array(item),
    complete: z.boolean(),
    parserVersion: z.string().min(1),
    fetchedAt: z.iso.datetime(),
    warnings: z.array(z.string()),
  })
export interface Reading<T> {
  items: T[]
  complete: boolean
  parserVersion: string
  fetchedAt: string
  warnings: string[]
}
