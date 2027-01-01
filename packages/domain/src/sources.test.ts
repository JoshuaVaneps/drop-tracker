import { readFileSync } from 'node:fs'
import { describe, expect, expectTypeOf, test } from 'vitest'
import { z } from 'zod'
import * as domain from './index.js'
import {
  announcementSchema,
  check,
  mailResultSchema,
  observationSchema,
  readingSchema,
  releaseSchema,
} from './index.js'
import type { Announcement, MailResult, Observation, Reading, Release, Result, ScanResult } from './index.js'

const announcement = {
  kind: 'DROP',
  retailer: 'example-outfitters',
  name: 'Night Market Collection',
  release: { precision: 'day', on: '2027-01-08', words: 'this Friday' },
  announcedAt: '2027-01-04T15:00:00Z',
}
const variant = { externalVariantId: 'P1-C1-M', availability: 'IN_STOCK', priceMinor: 3_995, currency: 'USD' }
const observation = {
  externalProductId: 'P1',
  canonicalUrl: 'https://shop.example/p/P1',
  name: 'Example Training Tee',
  variants: [variant],
}
const reasonFor = (schema: z.ZodType, input: unknown) => {
  const result = check(schema, input)
  return result.ok ? 'accepted' : result.reason
}

describe('FE-01 a release date says how exact it is, and no more', () => {
  test.each([
    ['a time', { precision: 'time', at: '2027-01-08T15:00:00Z', words: 'Friday 10am ET' }],
    ['a day', { precision: 'day', on: '2027-01-08', words: 'Friday' }],
    ['unknown, with the words', { precision: 'unknown', words: 'coming soon' }],
    ['unknown, with nothing said', { precision: 'unknown' }],
  ])('accepts %s', (_, release) => {
    expect(check(releaseSchema, release)).toEqual({ ok: true, value: release })
  })

  test.each([
    [
      'a day that carries a time',
      { precision: 'day', on: '2027-01-08T00:00:00Z', words: 'x' },
      /without a time/,
    ],
    [
      'a day with a time beside it',
      { precision: 'day', on: '2027-01-08', at: '2027-01-08T00:00:00Z', words: 'x' },
      /at/,
    ],
    ['a time that is only a day', { precision: 'time', at: '2027-01-08', words: 'x' }, /exact time in UTC/],
    [
      'a time without a zone',
      { precision: 'time', at: '2027-01-08T10:00:00', words: 'x' },
      /exact time in UTC/,
    ],
    [
      'a time in another zone',
      { precision: 'time', at: '2027-01-08T10:00:00-05:00', words: 'x' },
      /ending in Z/,
    ],
    ['unknown with a date', { precision: 'unknown', on: '2027-01-08' }, /on/],
    ['a date with no words to check it by', { precision: 'day', on: '2027-01-08' }, /words/],
    ['a day that does not exist', { precision: 'day', on: '2027-02-30', words: 'x' }, /must be a day/],
  ])('refuses %s', (_, release, reason) => {
    expect(reasonFor(releaseSchema, release)).toMatch(reason)
  })
})

describe('FE-01 announcements', () => {
  test('are cleaned on the way in', () => {
    const result = check(announcementSchema, { ...announcement, name: ' Night\u200B  Market ' })
    expect(result.ok && result.value.name).toBe('Night Market')
  })

  test('DATA-2 have no place for stock, so an email cannot claim any', () => {
    expect(reasonFor(announcementSchema, { ...announcement, availability: 'IN_STOCK' })).toMatch(
      /availability/,
    )
  })

  test.each([
    ['an unknown kind', { kind: 'NEWS' }, /^kind: /],
    ['a retailer that is not a short name', { retailer: 'Example Outfitters' }, /^retailer: .*hyphens/],
    ['a name that is only invisible', { name: '\u200B \n' }, /^name: is empty/],
    ['a script link', { productUrl: 'javascript:alert(1)' }, /^productUrl: is not an https address/],
  ])('refuse %s', (_, change, reason) => {
    expect(reasonFor(announcementSchema, { ...announcement, ...change })).toMatch(reason)
  })
})

describe('FE-01 observations', () => {
  test('keep an id exactly as the source wrote it', () => {
    const result = check(observationSchema, { ...observation, externalProductId: ' aB/1 ' })
    expect(result.ok && result.value.externalProductId).toBe(' aB/1 ')
  })

  test.each([
    [
      'a price without a currency',
      { variants: [{ ...variant, currency: undefined }] },
      /^variants\[0\]\.currency: .*together/,
    ],
    ['a currency without a price', { variants: [{ ...variant, priceMinor: undefined }] }, /together/],
    ['a currency we do not know', { variants: [{ ...variant, currency: 'XYZ' }] }, /add it to CURRENCIES/],
    [
      'a price with decimals',
      { variants: [{ ...variant, priceMinor: 39.95 }] },
      /^variants\[0\]\.priceMinor: /,
    ],
    [
      'a variant listed twice',
      { variants: [variant, { ...variant, availability: 'OUT_OF_STOCK' }] },
      /listed twice/,
    ],
    ['a blank id', { externalProductId: '  ' }, /^externalProductId: is empty/],
    ['an id with broken characters', { externalProductId: 'a\uD800' }, /decoded wrongly/],
    ['an address that is not https', { canonicalUrl: 'http://shop.example/p/1' }, /not an https address/],
  ])('refuse %s', (_, change, reason) => {
    expect(reasonFor(observationSchema, { ...observation, ...change })).toMatch(reason)
  })
})

describe('FE-01 one result type serves every source', () => {
  const reading = { complete: true, parserVersion: '1', fetchedAt: '2027-01-04T15:01:00Z', warnings: [] }

  test('and each source keeps its own item type', () => {
    expect(check(mailResultSchema, { ...reading, items: [announcement] }).ok).toBe(true)
    expect(reasonFor(mailResultSchema, { ...reading, items: [observation] })).toMatch(/^items\[0\]/)
    expect(check(readingSchema(z.number()), { ...reading, items: [1, 2] }).ok).toBe(true)
    expectTypeOf<MailResult>().toEqualTypeOf<Reading<Announcement>>()
    expectTypeOf<ScanResult>().toEqualTypeOf<Reading<Observation>>()
  })

  test('and a value can be used only after asking whether there is one', () => {
    expectTypeOf(check(releaseSchema, {})).toEqualTypeOf<Result<Release>>()
    expectTypeOf<Result<Release>>().not.toHaveProperty('value')
    expectTypeOf<Extract<Release, { precision: 'day' }>>().not.toHaveProperty('at')
  })

  test('and a reason names the field, never repeats the data, and stays short', () => {
    const secret = 'ada@private.example'
    const bad = { ...announcement, kind: secret, retailer: secret, productUrl: secret, announcedAt: secret }
    const reason = reasonFor(mailResultSchema, { ...reading, items: [bad, bad, bad] })
    expect(reason).toMatch(/^items\[0\]\.kind: .*; and 7 more$/)
    expect(reason).not.toContain(secret)
  })
})

test('FE-01 the README names everything the package exports', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const missing = Object.keys(domain).filter((name) => !readme.includes(`\`${name}\``))
  expect(missing).toEqual([])
})
