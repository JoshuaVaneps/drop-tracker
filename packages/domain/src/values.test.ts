import { describe, expect, test } from 'vitest'
import {
  MAX_PRICE_MINOR,
  canonicalAddress,
  cleanText,
  comparableName,
  currencySchema,
  parsePrice,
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
    ['only a host', 'https://shop.example', 'https://shop.example/'],
  ])('whatever is added: %s', (_, text, address) => {
    expect(canonicalAddress(text, rules)).toEqual({ ok: true, value: address })
    expect(canonicalAddress(address, rules)).toEqual({ ok: true, value: address }) // a second pass changes nothing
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
    ['an endless one', `https://shop.example/${'a'.repeat(3_000)}`, /https/],
  ])('refuses %s', (_, text, reason) => {
    const result = canonicalAddress(text, rules)
    expect(result.ok ? 'accepted' : result.reason).toMatch(reason)
  })
})

describe('FE-01 text and names', () => {
  test('invisible characters and extra spaces go, and the rest stays', () => {
    expect(cleanText(' Slate\u200B \n\t Tee\u00A0\u202E™ ')).toBe('Slate Tee ™')
    expect(cleanText('Café 50% – “A/B”')).toBe('Café 50% – “A/B”')
  })

  test('a reminder with more noise around it has the same name', () => {
    const same = [
      'Night Market Drop',
      'NIGHT  MARKET DROP!!!',
      '🔥 Night Market Drop 🔥',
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
