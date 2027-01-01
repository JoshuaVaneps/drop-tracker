import { describe, expect, test } from 'vitest'
import {
  MAX_PRICE_MINOR,
  canonicalAddress,
  cleanText,
  comparableName,
  currencySchema,
  httpsUrlSchema,
  parsePrice,
  textSchema,
} from './index.js'
import type { Currency } from './index.js'

describe('FE-01 a price becomes a whole number of the smallest unit', () => {
  test.each<[string, Currency, number]>([
    ['$39.95', 'USD', 3_995],
    ['39.95', 'USD', 3_995],
    ['  US$ 1,299.00 ', 'USD', 129_900],
    ['$39.95 USD', 'USD', 3_995],
    ['$40', 'USD', 4_000],
    ['0.00', 'USD', 0],
    // These three go wrong when multiplied by 100 as decimals.
    ['$1.15', 'USD', 115],
    ['$4.35', 'USD', 435],
    ['$1,136.10', 'USD', 113_610],
    ['C$64.00', 'CAD', 6_400],
    ['£18.50', 'GBP', 1_850],
    ['24.99\u00A0€', 'EUR', 2_499],
    ['¥4,400', 'JPY', 4_400],
    ['₩59,000', 'KRW', 59_000],
    ['KWD 12.250', 'KWD', 12_250],
    ['12', 'KWD', 12_000],
    ['1,250.000', 'KWD', 1_250_000],
    ['1,250,000', 'KWD', 1_250_000_000],
    ['CA$ 64.00 CAD', 'CAD', 6_400],
    ['21,474,836.47', 'USD', MAX_PRICE_MINOR],
  ])('%s in %s is %i', (text, currency, priceMinor) => {
    expect(parsePrice(text, currency)).toEqual({ ok: true, value: { priceMinor, currency } })
  })

  test.each<[string, string, Currency, RegExp]>([
    ['a comma that could be a decimal point', '39,95', 'USD', /written like 1,299\.00/],
    ['groups of the wrong size', '12,34.00', 'USD', /written like/],
    ['too many decimals', '39.955', 'USD', /has 3 decimals, and USD has 2/],
    ['too few decimals', '39.9', 'USD', /has 1 decimals/],
    ['decimals where there are none', '¥440.50', 'JPY', /JPY has 0/],
    ['two decimals where there are three', '12.25', 'KWD', /KWD has 3/],
    ['another currency', '€39.95', 'USD', /one USD price/],
    ['a range', '$39.95 - $59.95', 'USD', /one USD price/],
    ['a negative amount', '-$5.00', 'USD', /one USD price/],
    ['words', 'from $39.95', 'USD', /one USD price/],
    ['the mark twice', '$$5.00', 'USD', /one USD price/],
    ['two different marks', 'US$$5.00', 'USD', /one USD price/],
    ['a mark at both ends', '$5.00$', 'USD', /one USD price/],
    ['a comma that could be decimals', '12,250', 'KWD', /thousands or decimals/],
    ['nothing', '', 'USD', /one USD price/],
    ['only the mark', '$', 'USD', /one USD price/],
    ['more than the database holds', '21,474,836.48', 'USD', /too large/],
    ['an absurd number of digits', '9'.repeat(400), 'USD', /too large/],
  ])('refuses %s', (_, text, currency, reason) => {
    const result = parsePrice(text, currency)
    expect(result.ok ? 'accepted' : result.reason).toMatch(reason)
  })

  test('refuses an unknown currency, and says what to do', () => {
    expect(currencySchema.safeParse('XYZ').error?.issues[0]?.message).toMatch(/add it to CURRENCIES/)
    expect(currencySchema.safeParse('toString').success).toBe(false)
  })
})

describe('FE-01 one product has one address', () => {
  const rules = { hosts: ['shop.example', 'www.shop.example'], keep: ['color', 'size'] }

  test.each([
    ['tracking', 'https://shop.example/p/1?utm_source=mail&_kx=abc&who=ada', 'https://shop.example/p/1'],
    ['a fragment', 'https://shop.example/p/1#reviews', 'https://shop.example/p/1'],
    ['a slash at the end', 'https://shop.example/p/1/', 'https://shop.example/p/1'],
    ['capitals in the host', 'https://SHOP.example/p/1', 'https://shop.example/p/1'],
    ['the usual port', 'https://shop.example:443/p/1', 'https://shop.example/p/1'],
    ['steps back in the path', 'https://shop.example/a/../p/1', 'https://shop.example/p/1'],
    [
      'another order',
      'https://shop.example/p/1?size=L&x=1&color=2',
      'https://shop.example/p/1?color=2&size=L',
    ],
    ['small letters in an escape', 'https://shop.example/p/%c3%a5', 'https://shop.example/p/%C3%A5'],
    ['an escape nobody needs', 'https://shop.example/p/%7Ea%62', 'https://shop.example/p/~ab'],
    ['an escaped percent sign', 'https://shop.example/p/%2541', 'https://shop.example/p/%2541'],
    ['a quote in a value', "https://shop.example/p/1?color=a'b", 'https://shop.example/p/1?color=a%27b'],
    [
      'a very long tracking code',
      `https://shop.example/p/1?t=${'a'.repeat(3_000)}`,
      'https://shop.example/p/1',
    ],
    ['only a host', 'https://shop.example', 'https://shop.example/'],
  ])('whatever is added: %s', (_, text, address) => {
    expect(canonicalAddress(text, rules)).toEqual({ ok: true, value: address })
    // A second pass changes nothing, and neither does storing it.
    expect(canonicalAddress(address, rules)).toEqual({ ok: true, value: address })
    expect(httpsUrlSchema.parse(address)).toBe(address)
  })

  test('different products keep different addresses', () => {
    const texts = [
      '/p/1',
      '/p/2',
      '/P/1',
      '/p/1?color=1',
      '/p/1?color=2',
      '/p/1?color=1%262',
      '/p/1?color=1&color=2',
    ]
    const all = texts.map((t) => canonicalAddress(`https://shop.example${t}`, rules))
    expect(new Set(all.map((r) => (r.ok ? r.value : r.reason))).size).toBe(texts.length)
  })

  test('a parameter counts only for a retailer whose reader names it', () => {
    const plain = canonicalAddress('https://shop.example/p/1?color=2', { hosts: ['shop.example'] })
    expect(plain).toEqual({ ok: true, value: 'https://shop.example/p/1' })
  })

  test.each([
    ['another host', 'https://evil.example/p/1', /recorded hosts/],
    ['a host that only ends the same', 'https://notshop.example/p/1', /recorded hosts/],
    ['a host that only starts the same', 'https://shop.example.evil.example/p/1', /recorded hosts/],
    ['a subdomain nobody recorded', 'https://click.shop.example/p/1', /recorded hosts/],
    ['a name before an @', 'https://shop.example@evil.example/p/1', /user name/],
    ['a name on the right host', 'https://ada:secret@shop.example/p/1', /user name/],
    ['another port', 'https://shop.example:8443/p/1', /port/],
    ['http', 'http://shop.example/p/1', /https/],
    ['a script', 'javascript:alert(1)//shop.example', /https/],
    ['no address', 'p/1', /https/],
    ['an endless one', `https://shop.example/${'a'.repeat(3_000)}`, /longer than 2048/],
    [
      'one that grows too long when written out',
      `https://shop.example/${'é'.repeat(1_000)}`,
      /longer than 2048/,
    ],
  ])('refuses %s', (_, text, reason) => {
    const result = canonicalAddress(text, rules)
    expect(result.ok ? 'accepted' : result.reason).toMatch(reason)
  })
})

describe('FE-01 any stored address', () => {
  test.each([
    ['https:/shop.example/p', 'https://shop.example/p'],
    ['https://shop.example/\u0000\u202E\uD800', 'https://shop.example/%00%E2%80%AE%EF%BF%BD'],
  ])('is written as a browser would send it, case %#', (text, address) => {
    expect(httpsUrlSchema.parse(text)).toBe(address)
  })

  test.each([
    'https://shop.example@evil.example/p',
    'https://u:p@shop.example/',
    'http://shop.example/',
    'p/1',
  ])('refuses %s', (text) => {
    expect(httpsUrlSchema.safeParse(text).success).toBe(false)
  })
})

describe('FE-01 text and names', () => {
  // Found in email padding, in disguised names, and where a title was cut in the middle of an emoji.
  const nothing = [
    '\u200B',
    '\u200C',
    '\u200D',
    '\u034F',
    '\u2060',
    '\u2063',
    '\uFEFF',
    '\u00AD',
    '\uFE0F',
    '\uFE0F\u200D',
    '\u{E0041}',
    '\uD83D',
  ]

  test.each(nothing.map((text) => [JSON.stringify(text), text]))(
    '%s shows nothing, so it counts for nothing',
    (_, text) => {
      expect(textSchema(200).safeParse(text).success).toBe(false)
      expect(textSchema(20).parse(`Night${text} Market${`${text}\u00A0`.repeat(100)}`)).toBe('Night Market')
      expect(comparableName(`Ni${text}ght Market`)).toBe('night market')
    },
  )

  test('an emoji made of several parts stays whole', () => {
    for (const emoji of ['👩🏽‍💻', '❤️‍🔥', '👍🏽', '🇺🇸']) expect(cleanText(`Drop ${emoji}`)).toBe(`Drop ${emoji}`)
  })

  test('a very long run of punctuation is handled quickly', () => {
    const name = `a${'!'.repeat(200_000)}b`
    const started = performance.now()
    expect(comparableName(name)).toBe(name)
    expect(performance.now() - started).toBeLessThan(1_000)
  })

  test('invisible characters and extra spaces go, and the rest stays', () => {
    expect(cleanText(' Slate\u200B \n\t Tee\u00A0\u202E™ ')).toBe('Slate Tee ™')
    expect(cleanText('Café 50% – “A/B”')).toBe('Café 50% – “A/B”')
  })

  test('a reminder with more noise around it has the same name', () => {
    const same = [
      'Night Market Drop',
      'NIGHT  MARKET DROP!!!',
      '🔥 Night Market Drop 🔥',
      '👍🏽 Night Market Drop 🇺🇸',
      'Night Market Drop ❤️‍🔥',
      'Night Market Drop…',
    ]
    expect(new Set(same.map(comparableName))).toEqual(new Set(['night market drop']))
  })

  test('names that differ inside stay different, and no name becomes empty', () => {
    const names = [
      'Drop 1',
      'Drop 2',
      'Drop 1.5',
      'Drop 15',
      '.5 Mile',
      '5 Mile',
      'Tee²',
      'Tee2',
      'A-B',
      'A B',
      'Tee+',
      'Tee',
      '🔥',
      '🔥🔥',
      '!!!',
      '50% off',
      '50 off',
    ]
    const comparable = names.map(comparableName)
    expect(new Set(comparable).size).toBe(names.length)
    expect(comparable).not.toContain('')
  })
})

test('ARCH-3 a very long address is refused quickly', () => {
  const started = performance.now()
  const long = `https://shop.example${'/'.repeat(1_900_000)}x`
  expect(canonicalAddress(long, { hosts: ['shop.example'] })).toMatchObject({ ok: false, reason: /longer/ })
  expect(httpsUrlSchema.safeParse(long).success).toBe(false)
  expect(performance.now() - started).toBeLessThan(500)
})
