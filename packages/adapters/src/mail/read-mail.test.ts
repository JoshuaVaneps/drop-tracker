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

  test('a sale, with what it takes off and when it starts', async () => {
    const found = await items({
      subject: 'Winter Sale: up to 40% off',
      parts: { finePrint: '*Offer is valid from 1/13/27 at 9:00 AM PT through 1/20/27.' },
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
      parts: { finePrint: '*VIP MEMBER EXCLUSIVE: 50% off offer is valid today.' },
    })
    expect(found).toMatchObject([
      { name: '50% off', sale: { percentOff: 50, upTo: false, membersOnly: true } },
    ])
  })

  test('a restock and a sale in one mail are two announcements', async () => {
    const found = await items({ subject: 'Your favorites are back AND 50% off' })
    expect(found.map(({ kind }) => kind)).toEqual(['RESTOCK', 'SALE'])
  })

  test('a sale that invites to a collection is not a drop, and a menu entry is not a sale', async () => {
    const sale = await items({ subject: '40% off ends soon', parts: { lines: ['Shop the new collection'] } })
    const drop = await items({ subject: 'Just dropped', parts: { lines: ['Shop Sale', 'SALE'] } })
    expect([...sale, ...drop].map(({ kind }) => kind)).toEqual(['SALE', 'DROP'])
  })

  test.each([
    ['an order', { subject: 'Your order is almost here', parts: { lines: ['The new collection'] } }],
    ['an order number', { subject: 'Order #1234 confirmed' }],
    ['a password message', { subject: 'Reset your password' }],
  ])('SCN-47 %s announces nothing', async (_, mail) => {
    expect(await items(mail)).toEqual([])
  })

  test.each([
    [
      'a cart reminder',
      { subject: 'Check out now and score 40% off', parts: { lines: ['Your cart is waiting'] } },
    ],
    [
      'things left in a cart',
      { subject: '40% off', parts: { lines: ['The goodies you left in your cart'] } },
    ],
    ['a code for one person', { subject: 'Take 40% off', parts: { lines: ['PQ3ZK4P9XR'] } }],
    ['an offer for a new member', { subject: 'Your intro offer is waiting', parts: { lines: ['80% off'] } }],
  ])('SCN-50 %s announces nothing', async (_, mail) => {
    expect(await items(mail)).toEqual([])
  })

  test('SCN-50 a code for everyone is a sale', async () => {
    expect(
      await items({ subject: 'Take 40% off', parts: { lines: ['BLACKFRIDAY26', 'SAVE30NOW24'] } }),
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
  ['  ', 'Untitled'],
])('FE-01 "%s" is called "%s"', (subject, title) => {
  expect(titleFrom(subject)).toBe(title)
})
