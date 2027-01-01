import { z } from 'zod'
import { accept, refuse } from './result.js'
import type { Result } from './result.js'

/** `digits` is how many decimals the currency has. Longer marks come first, so "US$" is not read as "US" and "$". */
const CURRENCIES = {
  USD: { digits: 2, marks: ['US$', '$'] },
  CAD: { digits: 2, marks: ['CA$', 'C$', '$'] },
  AUD: { digits: 2, marks: ['AU$', 'A$', '$'] },
  GBP: { digits: 2, marks: ['£'] },
  EUR: { digits: 2, marks: ['€'] },
  JPY: { digits: 0, marks: ['JP¥', '¥', '￥'] },
  KRW: { digits: 0, marks: ['₩'] },
  KWD: { digits: 3, marks: [] },
} as const satisfies Record<string, { digits: number; marks: readonly string[] }>

export type Currency = keyof typeof CURRENCIES
export const currencySchema = z.enum(Object.keys(CURRENCIES) as [Currency, ...Currency[]], {
  error: 'is not a currency we know; add it to CURRENCIES with its number of decimals',
})

/** An amount in the currency's smallest unit: 3995 is $39.95, and ¥3995 is 3995. */
export interface Price {
  priceMinor: number
  currency: Currency
}

/** The largest amount the database column holds. */
export const MAX_PRICE_MINOR = 2_147_483_647
export const priceMinorSchema = z.int().nonnegative().max(MAX_PRICE_MINOR)

/**
 * Reads a price written the English way, such as "$1,299.00". The digits are joined as text and never multiplied, so
 * nothing is rounded. Anything with two possible meanings, such as "39,95", is refused.
 */
export function parsePrice(text: string, currency: Currency): Result<Price> {
  const { digits, marks } = CURRENCIES[currency]
  let amount = text.trim()
  for (const mark of [currency, ...marks]) {
    if (amount.startsWith(mark)) amount = amount.slice(mark.length).trimStart()
    if (amount.endsWith(mark)) amount = amount.slice(0, -mark.length).trimEnd()
  }
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?$/.exec(amount)
  if (!match)
    return refuse(`is not one ${currency} price written like 1,299${digits ? `.${'0'.repeat(digits)}` : ''}`)
  const [, whole = '', decimals] = match
  if (decimals !== undefined && decimals.length !== digits) {
    return refuse(`has ${decimals.length} decimals, and ${currency} has ${digits}`)
  }
  const priceMinor = Number(whole.replaceAll(',', '') + (decimals ?? '0'.repeat(digits)))
  if (priceMinor > MAX_PRICE_MINOR) return refuse('is too large to be a price')
  return accept({ priceMinor, currency })
}
