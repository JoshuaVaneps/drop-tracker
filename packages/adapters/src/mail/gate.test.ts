import { describe, expect, test } from 'vitest'
import { checkSender } from './gate.js'

const senders = [{ from: 'mail.shop.example', signedBy: ['mail.shop.example', 'send.shop.example'] }]
const FROM = { name: 'From', value: '"Shop" <news@mail.shop.example>' }
const result = (value: string) => ({ name: 'Authentication-Results', value })
const verdict = (...headers: { name: string; value: string }[]) => {
  const checked = checkSender(headers, senders)
  return checked.ok ? 'proven' : checked.reason
}
const PASS = 'dkim=pass header.i=@mail.shop.example header.s=s1 header.b=abc'

describe('SEC-1 only a proven sender is believed', () => {
  test.each([
    // The layouts Gmail really uses: quotes around the bounce address, and around a signature with odd characters.
    [
      'one signature',
      `mx.google.com; ${PASS}; spf=pass (google.com: domain of a=b@x.example designates 192.0.2.1 as permitted sender) smtp.mailfrom="a=b@x.example"; dmarc=pass (p=NONE) header.from=mail.shop.example`,
    ],
    [
      'two signatures',
      `mx.google.com;       dkim=pass header.i=@mailer.example header.s=a header.b=x;       ${PASS};       spf=none`,
    ],
    [
      'a quoted signature part',
      'mx.google.com; dkim=pass header.i=@mail.shop.example header.s=s1 header.b="V/ab+c="; spf=none',
    ],
    [
      'a name before the @',
      'mx.google.com; dkim=pass header.i=news@mail.shop.example header.s=s1 header.b=abc',
    ],
    [
      'another recorded signer',
      'mx.google.com; dkim=pass header.i=@SEND.shop.example header.s=s1 header.b=abc',
    ],
    [
      'a failed signature beside a good one',
      `mx.google.com; dkim=neutral (body hash did not verify) header.i=@x.example header.s=a header.b=b; ${PASS}`,
    ],
  ])('accepts %s', (_, value) => {
    expect(verdict(result(value), FROM)).toBe('proven')
  })

  test.each([
    ['no result at all', []],
    [
      'a failed signature',
      [result('mx.google.com; dkim=fail header.i=@mail.shop.example header.s=s1 header.b=abc')],
    ],
    [
      'a signature of someone else',
      [result('mx.google.com; dkim=pass header.i=@evil.example header.s=s1 header.b=abc')],
    ],
    [
      'a signer that only ends the same',
      [result('mx.google.com; dkim=pass header.i=@evil-mail.shop.example header.s=s1 header.b=abc')],
    ],
    [
      'a signer that only starts the same',
      [result('mx.google.com; dkim=pass header.i=@mail.shop.example.evil.example header.s=s1 header.b=a')],
    ],
    ['a result from another server', [result(`mx.evil.example; ${PASS}`)]],
    ['a server that only starts the same', [result(`mx.google.com.evil.example; ${PASS}`)]],
    [
      'a made-up pass inside the bounce address',
      [result(`mx.google.com; dkim=none; spf=pass smtp.mailfrom="x; ${PASS}; "@evil.example`)],
    ],
    [
      'a made-up pass inside a comment',
      [result(`mx.google.com; spf=pass (domain of "x); ${PASS}; ("@evil.example) smtp.mailfrom=x`)],
    ],
    [
      'a made-up pass inside a signature name',
      [result(`mx.google.com; dkim=pass header.i="x; ${PASS}; "@evil.example header.s=a`)],
    ],
    [
      'a made-up pass inside a signature comment',
      [result(`mx.google.com; dkim=fail (x "; ${PASS}) header.i=@evil.example`)],
    ],
  ])('refuses %s', (_, results) => {
    expect(verdict(...results, FROM)).not.toBe('proven')
  })

  test('a forged result inside the message is not believed, wherever it stands', () => {
    const real = result('mx.google.com; dkim=fail header.i=@mail.shop.example header.s=s1 header.b=abc')
    const forged = result(`mx.google.com; ${PASS}`)
    expect(verdict(real, forged, FROM)).not.toBe('proven')
    expect(verdict(real, FROM, forged)).not.toBe('proven')
  })

  test.each([
    ['another domain', 'Shop <news@evil.example>'],
    ['the right address as the name', '"news@mail.shop.example" <x@evil.example>'],
    ['the right address in brackets inside the name', '"<news@mail.shop.example>" <x@evil.example>'],
    ['a domain that only ends the same', 'news@evil-mail.shop.example'],
    ['nothing', ''],
  ])('SCN-36 refuses a sender with %s', (_, value) => {
    expect(verdict(result(`mx.google.com; ${PASS}`), { name: 'From', value })).toBe(
      'not from a recorded sender',
    )
  })

  test('two senders are no sender', () => {
    expect(verdict(result(`mx.google.com; ${PASS}`), FROM, FROM)).toBe('not from a recorded sender')
  })
})

test.each([
  'dkim=pass header.i=x@shop.example header.q=y@evil.example header.s=s',
  'dkim=pass header.i=a@b@c header.i=@shop.example',
  'dkim=pass header.i=@evil.example header.d=shop.example header.s=s',
])('SEC-1 a signature result that is not in the form Gmail writes is not believed: %s', (result) => {
  const headers = [
    { name: 'Authentication-Results', value: `mx.google.com; ${result}` },
    { name: 'From', value: ['news', 'shop.example'].join('@') },
  ]
  expect(checkSender(headers, [{ from: 'shop.example', signedBy: ['shop.example'] }]).ok).toBe(false)
})
