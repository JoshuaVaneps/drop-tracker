import { describe, expect, test, vi } from 'vitest'
import { buildRetailerMail, createFakeInbox } from '@drop-tracker/testing'
import type { FakeMail, MailParts } from '@drop-tracker/testing'
import { MailAccessError, mailReaders, readMail } from '../index.js'
import { titleFrom } from './phrases.js'

const ANIQI = 'aniqi.com'
const NOW = new Date('2027-01-04T15:05:00Z')

// Every retailer has to pass all of this. A new one joins by being in `mailReaders`.
describe.each(mailReaders)('FE-01 mail from $retailer', (reader) => {
  const [sender] = reader.senders
  const [host] = reader.addresses.hosts
  if (!sender || !host) throw new Error('a reader needs a sender and a host')
  const from = `news@${sender.from}`
  const page = (path: string) => `https://${host}${path}`

  const readOne = async (mail: Partial<FakeMail> & { parts?: MailParts }) => {
    const inbox = createFakeInbox()
    const { parts = {}, ...rest } = mail
    const id = inbox.add({ from, subject: 'News', ...buildRetailerMail(parts), ...rest })
    const list = await inbox.listSince()
    const summary = list.status === 'ok' ? list.mails.find((one) => one.id === id) : undefined
    if (!summary) throw new Error('not listed')
    return { inbox, outcome: await readMail(summary, { source: inbox, readers: mailReaders, now: NOW }) }
  }
  const items = async (mail: Parameters<typeof readOne>[0]) => {
    const { outcome } = await readOne(mail)
    if (outcome.outcome !== 'read') throw new Error(`${outcome.outcome}: ${outcome.reason}`)
    return outcome.result.items
  }

  test('SCN-37 a drop, with its name, its time and its page', async () => {
    const found = await items({
      subject: 'The Night Market Collection is coming 🔥',
      parts: {
        lines: ['Drops Friday at 10am ET'],
        links: [page('/collections/night-market?utm_source=mail&who=ada')],
      },
    })
    expect(found).toEqual([
      {
        kind: 'DROP',
        retailer: reader.retailer,
        name: 'Night Market Collection',
        release: { precision: 'time', at: '2027-01-08T15:00:00.000Z', words: 'Friday at 10am ET' },
        announcedAt: '2027-01-04T15:00:00.000Z',
        pageUrl: page('/collections/night-market'),
      },
    ])
  })

  test('a drop that is told only in pictures', async () => {
    const found = await items({
      subject: 'Worth the wait.',
      parts: { pictures: ['The new collection', 'Out now'] },
    })
    expect(found).toMatchObject([
      { kind: 'DROP', name: 'Worth the wait.', release: { precision: 'unknown', words: 'Out now' } },
    ])
  })

  test('a restock, with the address of the one product it names', async () => {
    const link = page('/products/example-tee')
    const found = await items({
      subject: 'RESTOCK: Example Tee',
      parts: { lines: ['It is back.'], links: [link, `${link}?size=L`] },
    })
    expect(found).toMatchObject([{ kind: 'RESTOCK', name: 'Example Tee', productUrl: link }])
  })

  test('several products name no single one', async () => {
    const [found] = await items({
      subject: 'Example Collection',
      parts: { links: [page('/products/a'), page('/products/b')] },
    })
    expect(found).not.toHaveProperty('productUrl')
  })

  test('a product with another name is not the one announced, and a sale page is not the page of a drop', async () => {
    const [found] = await items({
      subject: 'The Spring Collection is here',
      parts: { links: [page('/products/gift-card'), page('/collections/sale')] },
    })
    expect(found).not.toHaveProperty('productUrl')
    expect(found).not.toHaveProperty('pageUrl')
  })

  test('an address in the text version does not keep the punctuation after it', async () => {
    const text = `See ${page('/collections/spring')}.`
    expect(await items({ subject: 'The Spring Collection is here', text })).toMatchObject([
      { pageUrl: page('/collections/spring') },
    ])
  })

  const MENU = ['Shop Now', 'Leggings', 'New Arrivals', 'Tops', 'Sale: save up to 60% off', 'Mens']
  const linked = (entries: string[], around: string) =>
    entries
      .map((entry) => `<${around}><a href="https://clicks.mailer.example/m">${entry}</a></${around}>`)
      .join(' ')
  test.each([
    ['one entry per line', linked(MENU, 'p')],
    ['all in one line', `<p>${linked(MENU, 'span')}</p>`],
  ])('a menu announces nothing and changes nothing: %s', async (_, menu) => {
    const read = async (subject: string) =>
      (await items({ subject, html: `<body>${menu}<p>Hello</p></body>` })).map(({ kind, name }) => [
        kind,
        name,
      ])
    expect(await read('A note about our stores')).toEqual([])
    expect(await read('The Night Market Collection is here')).toEqual([['DROP', 'Night Market Collection']])
    expect(await read('20% off everything')).toEqual([['SALE', '20% off']])
  })

  test.each([
    ['40% off your entire order', [], ['SALE']],
    ['Take 50% off your order today', [], ['SALE']],
    ['Free gift with your order + new arrivals', [], ['DROP']],
    ['Reset your wardrobe: new arrivals', [], ['DROP']],
    ['The Bag is back in stock', [], ['RESTOCK']],
    ['Winter Sale: 50% off everything', ['Discount applied automatically in your cart'], ['SALE']],
    ['50% off everything', ['Discount applied automatically in your cart'], ['SALE']],
    ['New collection out now', ['Complete your order by Friday for free shipping'], ['DROP']],
    ['Winter Sale: 50% off', ['Get $10 off your next purchase'], ['SALE']],
    ['50% off everything', ['Use code 3DAYS40OFF'], ['SALE']],
    ['Now live: Night Market', [], ['DROP']],
    ['Available now: Night Market', [], ['DROP']],
    ['Our best sellers are finally back', [], ['RESTOCK']],
    ['Back again: the Oasis legging', [], ['RESTOCK']],
    ['40% off ends tonight', ['Plus: the Oasis Legging is back in stock'], ['RESTOCK', 'SALE']],
    ['BOGO: buy one get one free', [], ['SALE']],
    ['Our biggest sale is back', [], ['SALE']],
    ['70% off is back', [], ['SALE']],
    ['Free shipping is back', [], []],
    ['The Night Market Collection, final sale', [], ['DROP']],
    ['Drop everything: 50% off', [], ['SALE']],
    ['Last call for the Night Market Collection', [], []],
    ['Last chance: we will not restock', [], []],
    ['The Night Market Collection is here', ['Final Sale items cannot be returned'], ['DROP']],
    ['New arrivals', ['80% off your first order'], ['DROP']],
  ])('"%s" %j announces %j', async (subject, lines, kinds) => {
    expect((await items({ subject, parts: { lines } })).map(({ kind }) => kind)).toEqual(kinds)
  })

  test.each([
    ['Save an extra 40% today', [], '', { percentOff: 40, upTo: false, membersOnly: false }],
    ['40 percent off everything', [], '', { percentOff: 40, upTo: false, membersOnly: false }],
    ['Half off everything', [], '', { percentOff: 50, upTo: false, membersOnly: false }],
    ['30-50% off sitewide', [], '', { percentOff: 50, upTo: true, membersOnly: false }],
    ['Up to an extra 50% off', [], '', { percentOff: 50, upTo: true, membersOnly: false }],
    ['Big news', ['Up to', '50%', 'OFF'], '', { percentOff: 50, upTo: true, membersOnly: false }],
    ['Members get 50% off', [], '', { percentOff: 50, upTo: false, membersOnly: true }],
    [
      '30% off everything',
      [],
      '*Offer valid on regular price items. Cannot be combined with any other offer, including 80% off for new VIPs.',
      { percentOff: 30, upTo: false, membersOnly: false },
    ],
    [
      '50% off everything',
      [],
      '*Offer excludes gift cards and VIP membership fees.',
      { percentOff: 50, upTo: false, membersOnly: false },
    ],
  ])('the terms of "%s" %j %s', async (subject, lines, finePrint, sale) => {
    expect(await items({ subject, parts: { lines, finePrint } })).toMatchObject([{ kind: 'SALE', sale }])
  })

  test('fine print about another offer does not make a sale', async () => {
    const finePrint = '*Free shipping offer valid today. Cannot be combined with the 80% off new VIP offer.'
    expect(
      (await items({ subject: 'New arrivals are here', parts: { finePrint } })).map(({ kind }) => kind),
    ).toEqual(['DROP'])
  })

  const FRIDAY = { precision: 'time', at: '2027-01-08T15:00:00.000Z' }
  const UNKNOWN = { precision: 'unknown' }
  test.each([
    [
      'cut over two lines',
      'The Night Market Collection',
      ['Dropping', 'Friday, January 8 at 10am ET'],
      [FRIDAY],
    ],
    ['the start of a sale', 'Winter Sale: 40% off', ['Starts Friday at 10am ET'], [FRIDAY]],
    [
      'a sale beside a drop',
      'New arrivals + 50% off everything',
      ['Starts Friday at 10am ET'],
      [UNKNOWN, FRIDAY],
    ],
    [
      'a drop beside a sale',
      'The Night Market Collection is coming',
      ['Drops Friday at 10am ET with 20% off for members'],
      [FRIDAY, UNKNOWN],
    ],
  ])('a date goes to what it is about: %s', async (_, subject, lines, releases) => {
    expect((await items({ subject, parts: { lines } })).map(({ release }) => release)).toMatchObject(releases)
  })

  test('a mail taken for personal is noted when its subject reads like news', async () => {
    const { outcome } = await readOne({ subject: '40% off', parts: { lines: ['Your bag is waiting'] } })
    expect(outcome).toMatchObject({ result: { items: [], warnings: [/taken for a cart reminder/] } })
  })

  test('a line about unsubscribing at the top does not hide the news', async () => {
    const lines = ['Unsubscribe or view in browser', 'The new collection']
    expect(await items({ subject: 'Hello', parts: { lines } })).toHaveLength(1)
  })

  test('a sale, with what it takes off and when it starts', async () => {
    const found = await items({
      subject: 'Winter Sale: up to 40% off',
      parts: { finePrint: '*Offer begins 1/13/27 at 9:00 AM PT and ends 1/20/27.' },
    })
    expect(found).toMatchObject([
      {
        kind: 'SALE',
        name: 'Winter Sale',
        sale: { percentOff: 40, upTo: true, membersOnly: false },
        release: { at: '2027-01-13T17:00:00.000Z' },
      },
    ])
  })

  test('a sale for members, which the fine print says', async () => {
    const found = await items({
      subject: '50% off everything',
      parts: { finePrint: '*For VIP members only. This offer is good today.' },
    })
    expect(found).toMatchObject([
      { name: '50% off', sale: { percentOff: 50, upTo: false, membersOnly: true } },
    ])
  })

  test('a restock and a sale in one mail are two announcements', async () => {
    const found = await items({ subject: 'The classics are back AND 50% off' })
    expect(found.map(({ kind }) => kind)).toEqual(['RESTOCK', 'SALE'])
  })

  test('a sale that invites to a collection is not a drop, and a menu entry is not a sale', async () => {
    const sale = await items({ subject: '40% off ends soon', parts: { lines: ['Shop the new collection'] } })
    const drop = await items({ subject: 'Just dropped', parts: { lines: ['Shop Sale', 'SALE'] } })
    expect([...sale, ...drop].map(({ kind }) => kind)).toEqual(['SALE', 'DROP'])
  })

  test.each([
    ['an order', { subject: 'Your order leaves tomorrow', parts: { lines: ['The new collection'] } }],
    ['an order from a collection', { subject: 'Your order from the Night Market Collection has shipped' }],
    ['an order number', { subject: 'Order #1234 confirmed' }],
    ['a password message', { subject: 'Reset your password' }],
  ])('SCN-47 %s announces nothing', async (_, mail) => {
    expect(await items(mail)).toEqual([])
  })

  test.each([
    ['a cart reminder', { subject: 'Pay now and get 40% off', parts: { lines: ['Your cart is waiting'] } }],
    ['things left in a cart', { subject: '40% off', parts: { lines: ['Two things you left in your cart'] } }],
    [
      '"check out now", which is not "out now"',
      { subject: 'Check out now for 40% off', parts: { lines: ['Complete your order'] } },
    ],
    ['a code for one person', { subject: 'Take 40% off', parts: { lines: ['PQ3ZK4P9XR'] } }],
    ['an offer for a new member', { subject: 'Your welcome offer is ready', parts: { lines: ['80% off'] } }],
  ])('SCN-50 %s announces nothing', async (_, mail) => {
    expect(await items(mail)).toEqual([])
  })

  test('SCN-50 a code for everyone is a sale', async () => {
    expect(
      await items({ subject: 'Take 40% off', parts: { lines: ['WINTERFUN26', 'SAVE30NOW24'] } }),
    ).toHaveLength(1)
  })

  test('a mail we do not recognize is noted, so that a new layout is noticed', async () => {
    const { outcome } = await readOne({ subject: 'Hello there', parts: { lines: ['Some words'] } })
    expect(outcome).toMatchObject({
      outcome: 'read',
      result: { items: [], warnings: [/nothing recognized/] },
    })
  })

  test('hidden text announces nothing', async () => {
    expect(
      await items({ subject: 'Hello there', parts: { preview: 'The new collection just dropped, 50% off' } }),
    ).toEqual([])
  })

  test("SEC-1 the reader's name does not reach an announcement", async () => {
    const [found] = await items({
      subject: "Hey Ada, worth checking out Example's drop if you haven't already...",
    })
    expect(found?.name).toBe("Example's drop")
  })

  test.each([
    ['Ada Lovelace, the new styles are here', 'the new styles are here'],
    ['Just for Ada: Spring Collection', 'Spring Collection'],
    ['Good morning ada, the Spring Drop is here', 'Spring Drop'],
    ["Ada's Exclusive Drop is here", 'New drop'],
  ])('SEC-1 a known name of the reader is taken out of "%s"', async (subject, name) => {
    expect(await items({ subject, to: 'Ada Lovelace <ada@inbox.example>' })).toMatchObject([{ name }])
  })

  test("SEC-1 a sale does not carry the reader's name, also when only our own settings know it", async () => {
    const inbox = createFakeInbox()
    inbox.add({ from, subject: '40% off', ...buildRetailerMail({ lines: ['Ada Lovelace Birthday Sale'] }) })
    const list = await inbox.listSince()
    const [summary] = list.status === 'ok' ? list.mails : []
    if (!summary) throw new Error('not listed')
    const outcome = await readMail(summary, {
      source: inbox,
      readers: mailReaders,
      now: NOW,
      readerNames: ['Ada'],
    })
    expect(outcome).toMatchObject({ result: { items: [{ kind: 'SALE', name: '40% off' }] } })
  })

  test.each([
    '/t/Ada-77f3c1/collections/new',
    '/collections/new&uid=77f3c1',
    '/collections/new;sid=77f3c1',
    '/collections/new%3Fuid%3D77f3c1',
    '/collections/ada@inbox.example',
    '/redirect/evil.example/collections/new',
    '/t/77f3c1/products/spring',
  ])('SEC-1 an address that could identify the reader is left out: %s', async (path) => {
    const [found] = await items({ subject: 'Spring Collection', parts: { links: [page(path)] } })
    expect(found).toMatchObject({ kind: 'DROP', name: 'Spring Collection' })
    expect(JSON.stringify(found)).not.toMatch(/77f3c1|inbox|evil/)
  })

  test.each([
    ['a link of a million slashes', { text: `https://${host}${'/'.repeat(1_200_000)}x` }],
    ['styles made of spaces', { html: `<p style="color:a${' '.repeat(1_900)}b">x</p>`.repeat(600) }],
    [
      'fine print without end',
      {
        html: Array.from({ length: 600 }, (_, i) => `<p>*offer ${i} valid ${'from. '.repeat(320)}</p>`).join(
          '',
        ),
      },
    ],
  ])('ARCH-3 %s does not hold up the rest', async (_, body) => {
    const started = performance.now()
    const { outcome } = await readOne({ subject: '50% off', ...body })
    const took = performance.now() - started
    // Refused for its size, it would prove nothing.
    expect(outcome.outcome).toBe('read')
    // Without the limits this takes far longer. With them it takes about a tenth of this, so a slow CI machine passes too.
    expect(took).toBeLessThan(1_500)
  })

  test('a link to another host, or with a tracking code, never reaches an announcement', async () => {
    const found = await items({
      subject: 'Example Collection',
      parts: { links: ['https://evil.example/collections/x', `https://${host}.evil.example/collections/x`] },
    })
    expect(JSON.stringify(found)).not.toMatch(/evil|clicks\.mailer/)
  })

  test('SCN-44 reading requests nothing', async () => {
    const request = vi.spyOn(globalThis, 'fetch')
    await items({
      subject: 'Example Collection',
      parts: { links: [page('/collections/x')], pictures: ['x'] },
    })
    expect(request).not.toHaveBeenCalled()
    request.mockRestore()
  })

  test.each([
    ['an unknown sender', { from: 'news@evil.example' }],
    ['no valid signature', { signedBy: null }],
    ["someone else's signature", { signedBy: 'evil.example' }],
    ['no result from Gmail', { gmailResult: null }],
  ])('SCN-36 mail with %s is never opened', async (_, mail) => {
    const { inbox, outcome } = await readOne({ subject: 'The new collection', ...mail })
    expect(outcome.outcome).toBe('ignored')
    expect(inbox.opened).toEqual([])
  })

  test('ARCH-3 a broken mail is reported, without its text', async () => {
    const { outcome } = await readOne({ subject: 'Secret words', html: '<div>'.repeat(10_000) })
    expect(outcome).toMatchObject({ outcome: 'unreadable', retailer: reader.retailer })
    expect(JSON.stringify(outcome)).not.toContain('Secret')
  })
})

test('SCN-50 a mail that the mail service sent by itself to one person announces nothing', async () => {
  const inbox = createFakeInbox()
  inbox.add({
    from: `news@${ANIQI}`,
    subject: 'The new collection',
    headers: { 'X-Kmail-Flow': 'abc' },
    text: 'x',
  })
  const list = await inbox.listSince()
  const [summary] = list.status === 'ok' ? list.mails : []
  if (!summary) throw new Error('not listed')
  const outcome = await readMail(summary, { source: inbox, readers: mailReaders, now: NOW })
  expect(outcome).toMatchObject({ outcome: 'read', result: { items: [], warnings: [] } })
})

test('ARCH-3 lost access is an error of its own, and not a mail without news', async () => {
  const inbox = createFakeInbox()
  inbox.add({ from: `news@${ANIQI}`, subject: 'x', text: 'x' })
  const list = await inbox.listSince()
  const [summary] = list.status === 'ok' ? list.mails : []
  if (!summary) throw new Error('not listed')
  inbox.refuseAccess(new MailAccessError('access was withdrawn'))
  await expect(readMail(summary, { source: inbox, readers: mailReaders, now: NOW })).rejects.toThrow(
    MailAccessError,
  )
})

test.each([
  ['RESTOCK: Example Tee', 'Example Tee'],
  ['Hi Ada! Example Tee is back', 'Example Tee is back'],
  ['Ada, the Spring Drop is here', 'Spring Drop'],
  ['Your NEW 2027 Arrivals 👀', 'NEW 2027 Arrivals'],
  ['NEW DROP: Naruto Hoodie', 'Naruto Hoodie'],
  ['New Collection: Spring Edit', 'Spring Edit'],
  ['The New Collection is here', 'The New Collection is here'],
  ['  ', undefined],
])('FE-01 "%s" is called "%s"', (subject, title) => {
  expect(titleFrom(subject)).toBe(title)
})
