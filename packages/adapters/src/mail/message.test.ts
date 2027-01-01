import { describe, expect, test } from 'vitest'
import { buildMail } from '@drop-tracker/testing'
import type { FakeMail } from '@drop-tracker/testing'
import { visibleText } from './html.js'
import { MAX_MAIL_BYTES, readMessage } from './message.js'

const read = (mail: Partial<FakeMail>) =>
  readMessage(buildMail({ from: 'news@shop.example', subject: 'Hello', ...mail }).raw)
const lines = (html: string) => {
  const result = visibleText(html)
  return result.ok ? result.value.lines : [result.reason]
}

describe('FE-01 a mail becomes what a person would read', () => {
  test.each(['base64', 'quoted-printable'] as const)(
    'in %s, with characters of any kind',
    async (encoding) => {
      const words =
        'Café “Night” 🔥 — 50% = half, a line that is long enough to be wrapped by the mail program, twice over'
      const result = await read({
        encoding,
        subject: 'Nächster Drop 🔥',
        html: `<p>${words}</p>`,
        text: 'other',
      })
      expect(result).toMatchObject({ ok: true, value: { subject: 'Nächster Drop 🔥', lines: [words] } })
    },
  )

  test('from the text version when there is no HTML', async () => {
    expect(await read({ text: 'One\n\nTwo\nTwo' })).toMatchObject({
      ok: true,
      value: { lines: ['One', 'Two'] },
    })
  })

  test('with addresses from both versions, cut where the address ends', async () => {
    const result = await read({
      text: '[Shop](https://shop.example/a)\u200b (https://shop.example/b)',
      html: '<a href="https://t.example/1">x</a>',
    })
    expect(result.ok && result.value.links).toEqual([
      'https://shop.example/a',
      'https://shop.example/b',
      'https://t.example/1',
    ])
  })

  test('with one line for each block, and the words of pictures', () => {
    expect(
      lines('<div>One <b>bold</b> word</div><td>Two</td><img alt="Three"><p>A&amp;B &nbsp; C<br>Four'),
    ).toEqual(
      ['One bold word', 'Two', 'Three A&B C', 'Four'].flatMap((line) =>
        line === 'Three A&B C' ? ['Three', 'A&B C'] : [line],
      ),
    )
  })

  test.each([
    ['a script', '<script>drop()</script>'],
    ['a style', '<style>.drop{}</style>'],
    ['the title', '<head><title>Drop</title></head>'],
    ['display none', '<div style="color:red; DISPLAY : none"><p>Drop <img alt="Drop"></p></div>'],
    ['invisible', '<p style="visibility:hidden">Drop</p>'],
    ['no height', '<p style="max-height:0px;overflow:hidden">Drop</p>'],
    ['see-through', '<p style="opacity:0">Drop</p>'],
    ['size zero', '<p style="font-size:0px">Drop</p>'],
    ['the hidden attribute', '<p hidden>Drop</p>'],
    ['a comment', '<!-- Drop -->'],
  ])('SCN-47 without %s', (_, html) => {
    expect(lines(`${html}<p>Seen</p>`)).toEqual(['Seen'])
  })

  test('but text that is visible again inside size zero is read, as retailers build it', () => {
    expect(lines('<td style="font-size:0"><p style="font-size:16px">Seen</p><img alt="Too"></td>')).toEqual([
      'Seen',
      'Too',
    ])
    expect(lines('<p style="opacity:0.9;max-height:09px;font-size:0.9em">Seen</p>')).toEqual(['Seen'])
  })
})

describe('ARCH-3 a mail built to do harm ends quickly, with a reason', () => {
  const nested = (depth: number) => {
    const open = Array.from(
      { length: depth },
      (_, i) => `--b${i + 1}\r\nContent-Type: multipart/mixed; boundary="b${i + 2}"\r\n\r\n`,
    )
    return open.join('')
  }
  const cases: [string, Partial<FakeMail>, RegExp][] = [
    ['too large', { text: 'a'.repeat(MAX_MAIL_BYTES) }, /too large/],
    ['parts inside parts', { rawBody: nested(50) }, /too many parts/],
    ['a great many parts', { rawBody: '--b1\r\n\r\nx\r\n'.repeat(5_000) }, /too many parts/],
    ['elements inside each other', { html: '<div>'.repeat(200_000) }, /inside each other/],
    [
      'elements that close others',
      { html: '<b>'.repeat(399) + '</i>'.repeat(300_000) + '<b>'.repeat(5_000) },
      /./,
    ],
    ['a great many elements', { html: '<br>'.repeat(300_000) }, /too many elements/],
    ['one endless line', { html: `<p>${'up to 1 new '.repeat(100_000)}</p>` }, /^$/],
    ['one endless tag', { html: `<p style="${'a:b;'.repeat(300_000)}">x</p>` }, /^$/],
  ]
  test.each(cases)('%s', async (_, mail, reason) => {
    const started = performance.now()
    const result = await read(mail)
    expect(performance.now() - started).toBeLessThan(2_000)
    expect(result.ok ? '' : result.reason).toMatch(reason)
  })

  test('bytes that are no text at all', async () => {
    const noise = Uint8Array.from({ length: 50_000 }, (_, i) => (i * 7_919) % 256)
    await expect(readMessage(noise)).resolves.toHaveProperty('ok')
    await expect(readMessage(new Uint8Array())).resolves.toMatchObject({ ok: false })
  })

  test('a mail inside a mail is not read as part of it', async () => {
    const rawBody =
      '--b1\r\nContent-Type: text/plain\r\n\r\nOuter\r\n--b1\r\nContent-Type: message/rfc822\r\n\r\nSubject: Inner\r\n\r\nInner drop\r\n--b1--\r\n'
    expect(await read({ rawBody })).toMatchObject({ ok: true, value: { subject: 'Hello', lines: ['Outer'] } })
  })
})

test.each([
  'height:0;overflow:hidden',
  'max-height:0em',
  'font:0/0 a',
  'font-size:.1px',
  'transform:scale(0)',
  'opacity:.0',
  'opacity:0%',
  'color:transparent',
  'left:-9999px',
  'text-indent:-9999px',
  'visibility:collapse',
  '/*a*/display:none',
  'display:/**/none !important',
])('ARCH-3 text hidden with "%s" is not read', (style) => {
  expect(visibleText(`<div style="${style}">Secret</div><p>Seen</p>`)).toMatchObject({
    value: { lines: ['Seen'] },
  })
})

test.each(['dialog', 'iframe', 'datalist'])('ARCH-3 what is inside <%s> is not read', (name) => {
  expect(visibleText(`<${name}><p>Secret</p></${name}><p>Seen</p>`)).toMatchObject({
    value: { lines: ['Seen'] },
  })
})

test.each([
  'opacity:0.9',
  'height:0',
  'font-size:10px',
  'font:bold 12px/1 a',
  'left:-5px',
  'max-height:100px',
])('FE-01 text with "%s" is read', (style) => {
  expect(visibleText(`<div style="${style}">Seen</div>`)).toMatchObject({ value: { lines: ['Seen'] } })
})

test('SEC-1 a mail with two subjects is refused', async () => {
  const mail = 'Subject: One\r\nSubject: Two\r\nContent-Type: text/plain\r\n\r\nHello'
  expect(await readMessage(new TextEncoder().encode(mail))).toMatchObject({ ok: false, reason: /twice/ })
})
