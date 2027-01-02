import { describe, expect, test } from 'vitest'
import { availabilitySchema, eventDtoSchema, scanResultSchema, watchRuleInputSchema } from './index.js'

const rule = {
  monitorId: '7f1f3f0e-5b1c-4a6e-9d53-0a6d2f6f1c11',
  enabled: true,
  eventTypes: ['RESTOCK'],
  categories: [],
  sizes: ['L'],
  colors: [],
  channelId: '0c0c6f3e-0d0a-4b57-8f0e-7d8f8f3c2b22',
}

describe('FE-01 shared contracts', () => {
  test('accept a valid watch rule and return it typed', () => {
    expect(watchRuleInputSchema.parse(rule).sizes).toEqual(['L'])
  })

  test('accept a rule for a whole retailer, and for announcements', () => {
    const { monitorId, ...rest } = rule
    const input = { ...rest, retailerId: monitorId, eventTypes: ['DROP_ANNOUNCED', 'NEW_PRODUCT'] }
    expect(watchRuleInputSchema.safeParse(input).success).toBe(true)
  })

  test.each([
    ['an unknown field, such as a user id', { ...rule, userId: 'someone-else' }],
    ['neither a retailer nor a page', { ...rule, monitorId: undefined }],
    ['both a retailer and a page', { ...rule, retailerId: rule.monitorId }],
    ['no event type', { ...rule, eventTypes: [] }],
    ['an id that is not a UUID', { ...rule, monitorId: '1' }],
    ['more filters than allowed', { ...rule, sizes: Array.from({ length: 51 }, (_, i) => `S${i}`) }],
  ])('refuse %s', (_, input) => {
    expect(watchRuleInputSchema.safeParse(input).success).toBe(false)
  })

  test('refuse a product link that is not https, so a feed cannot carry a script link', () => {
    const event = {
      id: rule.monitorId,
      eventType: 'NEW_PRODUCT',
      retailer: 'Example Outfitters',
      productName: 'Example Training Tee',
      productUrl: 'javascript:alert(1)',
      detectedAt: '2027-01-01T15:31:00Z',
    }
    expect(eventDtoSchema.safeParse(event).success).toBe(false)
    expect(eventDtoSchema.safeParse({ ...event, productUrl: 'https://shop.example/p/1' }).success).toBe(true)
  })
})

test('DATA-2 unknown stock is its own value, and a scan must say whether it is complete', () => {
  expect(availabilitySchema.options).toContain('UNKNOWN')
  const scan = { items: [], parserVersion: '1', fetchedAt: '2027-01-01T00:00:00Z', warnings: [] }
  expect(scanResultSchema.safeParse(scan).success).toBe(false)
  expect(scanResultSchema.safeParse({ ...scan, complete: false }).success).toBe(true)
})
