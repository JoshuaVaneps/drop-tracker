import { describe, expect, test } from 'vitest'
import { announcementKey, newColorKey, newProductKey, restockKey } from './index.js'

/** Every text of one to three characters made from the ones that could confuse a key. */
const awkward = (() => {
  const letters = ['/', '%', '2', 'F', ' ']
  const grow = (texts: string[]) => texts.flatMap((t) => letters.map((l) => t + l))
  const two = grow(letters)
  return [...letters, ...two, ...grow(two)]
})()

describe('FE-01 event keys', () => {
  test('two different ids never give the same key, whatever characters they use', () => {
    const keys = new Set<string>()
    let count = 0
    for (const region of awkward) {
      for (const externalProductId of awkward) {
        keys.add(newProductKey({ retailer: 'example', region, externalProductId }))
        count++
      }
    }
    expect(count).toBe(155 * 155)
    expect(keys.size).toBe(count)
  })

  test('two kinds of event about the same ids have different keys', () => {
    const keys = [
      newColorKey({ productId: 'a', externalColorId: '1' }),
      restockKey({ variantId: 'a', revision: 1 }),
      announcementKey({ announcementId: 'a', revision: 1 }),
    ]
    expect(new Set(keys).size).toBe(3)
  })

  test('have a fixed form, because stored keys must still match after an update', () => {
    expect(newProductKey({ retailer: 'example', region: 'US', externalProductId: 'A/1 b' })).toBe(
      'new-product/example/US/A%2F1%20b',
    )
    expect(newColorKey({ productId: 'p', externalColorId: 'Blå' })).toBe('new-color/p/Bl%C3%A5')
    expect(restockKey({ variantId: 'v', revision: 2 })).toBe('restock/v/2')
    expect(announcementKey({ announcementId: 'n', revision: 1 })).toBe('announcement/n/1')
  })

  test('keep capitals apart, because a source may mean something by them', () => {
    const of = (externalProductId: string) =>
      newProductKey({ retailer: 'e', region: 'US', externalProductId })
    expect(of('ab')).not.toBe(of('AB'))
  })

  test.each([0, -1, 1.5, NaN, Infinity])('refuse %s as a revision', (revision) => {
    expect(() => restockKey({ variantId: 'v', revision })).toThrow(/whole number/)
    expect(() => announcementKey({ announcementId: 'a', revision })).toThrow(/whole number/)
  })

  test('refuse a missing part, which would make different events look alike', () => {
    expect(() => newProductKey({ retailer: 'e', region: '', externalProductId: '1' })).toThrow(/every part/)
    expect(() => newProductKey({ retailer: 'e', region: 'US', externalProductId: '\uD800' })).toThrow(
      /broken/,
    )
  })
})
