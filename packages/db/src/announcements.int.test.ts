import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { insertSample } from '../scripts/sample.js'
import type { Sample } from '../scripts/sample.js'
import { createClient } from './client.js'
import { client, createDatabase } from './database.js'
import type { Prisma } from './generated/client.js'

const address = (name: string) => {
  const url = process.env[name]
  if (!url) throw new Error('Run pnpm test:integration, which prepares the database.')
  return url
}
const { prisma, close } = createClient(address('MIGRATION_DATABASE_URL'))
const api = createDatabase(address('API_DATABASE_URL'))
const worker = createDatabase(address('WORKER_DATABASE_URL'))

const UNIQUE = 'P2002'
const FOREIGN_KEY = 'P2003'
const DENIED = /permission denied/
const SEEN = new Date('2027-01-04T15:00:00Z')
let sample: Sample
let other: Sample
let inboxId: string
let announcementId: string

const message = (data: Partial<Prisma.MailMessageUncheckedCreateInput> = {}) => ({
  inboxId,
  externalId: randomUUID(),
  receivedAt: SEEN,
  outcome: 'READ' as const,
  retailerId: sample.retailerId,
  parserVersion: '1',
  ...data,
})
const announcement = (firstMessageId: string) => ({
  retailerId: sample.retailerId,
  firstMessageId,
  kind: 'DROP' as const,
  name: 'Night Market Collection',
  releasePrecision: 'DAY' as const,
  releaseOn: new Date('2027-01-08'),
  releaseWords: 'this Friday',
  firstAnnouncedAt: SEEN,
  lastAnnouncedAt: SEEN,
})
const event = () => ({
  monitorId: sample.monitorId,
  retailerId: sample.retailerId,
  type: 'DROP_ANNOUNCED' as const,
  announcementId,
  announcementKind: 'DROP' as const,
  occurredAt: SEEN,
  dedupeKey: randomUUID(),
  payload: {},
})

beforeAll(async () => {
  sample = await insertSample(prisma, randomUUID())
  other = await insertSample(prisma, randomUUID())
  inboxId = (await prisma.inbox.create({ data: { slug: randomUUID(), connectedAt: SEEN } })).id
  const { id } = await prisma.mailMessage.create({ data: message() })
  announcementId = (await prisma.announcement.create({ data: announcement(id) })).id
})
afterAll(() => Promise.all([close(), api.close(), worker.close()]))

describe('BE-01 the database refuses a second copy', () => {
  test('of a message, and not of the same id in another inbox', async () => {
    const data = message()
    await prisma.mailMessage.create({ data })
    await expect(prisma.mailMessage.create({ data })).rejects.toMatchObject({ code: UNIQUE })
    const second = await prisma.inbox.create({ data: { slug: randomUUID(), connectedAt: SEEN } })
    await expect(prisma.mailMessage.create({ data: { ...data, inboxId: second.id } })).resolves.toBeDefined()
  })

  test('of an announcement, when two jobs read the same mail', async () => {
    const { id } = await prisma.mailMessage.create({ data: message() })
    const results = await Promise.allSettled(
      [1, 2].map(() => prisma.announcement.create({ data: announcement(id) })),
    )
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    // One mail may still announce a drop and a sale.
    const sale = { ...announcement(id), kind: 'SALE' as const, saleUpTo: false, saleMembersOnly: true }
    await expect(prisma.announcement.create({ data: sale })).resolves.toBeDefined()
  })
})

describe('BE-01 an event is about exactly one thing', () => {
  const create = (data: object) => prisma.event.create({ data: { ...event(), ...data } })

  test('a product, or an announcement', async () => {
    await expect(create({})).resolves.toBeDefined()
    await expect(
      create({
        type: 'NEW_PRODUCT',
        announcementId: null,
        announcementKind: null,
        productId: sample.productId,
      }),
    ).resolves.toBeDefined()
  })

  test.each([
    ['nothing', () => ({ announcementId: null })],
    ['both', () => ({ productId: sample.productId })],
    [
      'an announcement, while its type is for products',
      () => ({ type: 'NEW_PRODUCT', announcementKind: null }),
    ],
    [
      'a product, while its type is for announcements',
      () => ({ announcementId: null, productId: sample.productId }),
    ],
    ['a color without its product', () => ({ colorwayId: sample.colorwayId })],
  ])('and not %s', async (_, data) => {
    await expect(create(data())).rejects.toThrow(/check constraint|_check/i)
  })

  test('and its announcement is of the same retailer', async () => {
    await expect(create({ retailerId: other.retailerId })).rejects.toMatchObject({ code: FOREIGN_KEY })
  })

  test('and its type is the kind of its announcement', async () => {
    const sale = { type: 'SALE_ANNOUNCED', announcementKind: 'SALE' }
    await expect(create(sale)).rejects.toMatchObject({ code: FOREIGN_KEY })
    await expect(create({ type: 'SALE_ANNOUNCED' })).rejects.toThrow(/_check/)
    await expect(create({ announcementKind: null })).rejects.toThrow(/_check/)
  })
})

test('BE-01 an announcement stays with the retailer that sent the mail', async () => {
  const { id } = await prisma.mailMessage.create({ data: message() })
  const mixed = { ...announcement(id), retailerId: other.retailerId }
  await expect(prisma.announcement.create({ data: mixed })).rejects.toMatchObject({ code: FOREIGN_KEY })
})

describe('BE-01 the database refuses what cannot be true', () => {
  const change = (data: object) => prisma.announcement.update({ where: { id: announcementId }, data })
  const rule = (data: object) => prisma.watchRule.update({ where: { id: sample.ada.ruleId }, data })
  const mail = (data: object) => prisma.mailMessage.create({ data: message(data) })
  const box = (data: object) => prisma.inbox.update({ where: { id: inboxId }, data })
  const LONG = 'x'.repeat(2_048)

  test.each([
    ['a day that also has a time', () => change({ releaseAt: SEEN })],
    ['an exact time without one', () => change({ releasePrecision: 'TIME', releaseOn: null })],
    ['an unknown date with a day', () => change({ releasePrecision: 'UNKNOWN' })],
    ['a date without the words it came from', () => change({ releaseWords: null })],
    ['a drop with a percentage', () => change({ salePercentOff: 40 })],
    ['a sale that does not say for whom', () => change({ kind: 'SALE', saleUpTo: true })],
    [
      'a sale of 100%',
      () => change({ kind: 'SALE', saleUpTo: true, saleMembersOnly: false, salePercentOff: 100 }),
    ],
    ['a last mail before the first', () => change({ lastAnnouncedAt: new Date('2027-01-01') })],
    ['a negative revision', () => change({ revision: -1 })],
    ['a link that is not https', () => change({ pageUrl: 'javascript:alert(1)' })],
    ['a name as long as a mail', () => change({ name: 'x'.repeat(201) })],
    ['words as long as a mail', () => change({ releaseWords: 'x'.repeat(201) })],
    ['a product address with a sentence in it', () => change({ productUrl: 'https://shop.example/a b' })],
    ['a product address as long as a mail', () => change({ productUrl: `https://shop.example/${LONG}` })],
    ['a page address as long as a mail', () => change({ pageUrl: `https://shop.example/${LONG}` })],
    ['an address of nowhere', () => change({ productUrl: 'https://' })],
    ['a mail id as long as a mail', () => mail({ externalId: LONG })],
    ['a reader version as long as a mail', () => mail({ parserVersion: LONG })],
    ['an inbox position as long as a mail', () => box({ position: LONG })],
    ['an email address as the name of an inbox', () => box({ slug: ['ada', 'example.com'].join('@') })],
    ['a name of an inbox as long as a mail', () => box({ slug: LONG })],
    ['an ignored mail that names a retailer', () => mail({ outcome: 'IGNORED' })],
    ['a mail that was read, of no retailer', () => mail({ retailerId: null })],
    ['a rule for nothing', () => rule({ monitorId: null })],
    ['a rule for a retailer and a page', () => rule({ retailerId: sample.retailerId })],
  ])('%s', async (_, attempt) => {
    await expect(attempt()).rejects.toThrow(/check constraint|_check/i)
  })

  test('but accepts a rule for a whole retailer', async () => {
    const { retailerId } = sample
    await expect(rule({ monitorId: null, retailerId, eventTypes: ['SALE_ANNOUNCED'] })).resolves.toBeDefined()
  })
})

describe('SEC-1 what is private in a mail stays in the mail', () => {
  test('these are all the columns that can hold text, and none is for what a mail says or who sent it', async () => {
    const rows = await prisma.$queryRaw<{ name: string }[]>`
      select table_name || '.' || column_name as name from information_schema.columns
      where table_schema = 'public' and table_name in ('inboxes', 'mail_messages', 'announcements')
        and data_type not in ('uuid', 'integer', 'boolean', 'date', 'timestamp with time zone', 'USER-DEFINED')
      order by 1`
    expect(rows.map((r) => r.name)).toEqual([
      'announcements.name',
      'announcements.page_url',
      'announcements.product_url',
      'announcements.release_words',
      'inboxes.position',
      'inboxes.slug',
      'mail_messages.external_id',
      'mail_messages.parser_version',
    ])
  })

  test('the API reads announcements, and nothing about the inbox', async () => {
    const where = { id: announcementId }
    const found = await api[client].announcement.findMany({ where, omit: { firstMessageId: true } })
    expect(found).toHaveLength(1)
    await expect(api[client].announcement.findMany({ where })).rejects.toThrow(DENIED)
    await expect(api[client].inbox.findMany()).rejects.toThrow(DENIED)
    await expect(api[client].mailMessage.findMany()).rejects.toThrow(DENIED)
    await expect(api[client].announcement.updateMany({ data: { revision: 9 } })).rejects.toThrow(DENIED)
  })

  test('even a grant given by mistake would show the API no mail', async () => {
    const undo = new Error('undo')
    const look = prisma.$transaction(async (tx) => {
      await tx.$executeRaw`grant select on inboxes, mail_messages to drop_tracker_api`
      await tx.$executeRaw`set local role drop_tracker_api`
      expect([await tx.inbox.count(), await tx.mailMessage.count()]).toEqual([0, 0])
      throw undo
    })
    await expect(look).rejects.toThrow(undo)
  })

  test('the worker keeps the records, and cannot move them or decide which mail may alert', async () => {
    const db = worker[client]
    const { id } = await db.mailMessage.create({ data: message() })
    const made = await db.announcement.create({ data: announcement(id) })
    await db.announcement.updateMany({ where: { id: made.id }, data: { revision: 1, lastAnnouncedAt: SEEN } })
    await db.mailMessage.updateMany({ where: { id }, data: { parserVersion: '2' } })
    await db.inbox.updateMany({ where: { id: inboxId }, data: { position: '7', health: 'ACCESS_LOST' } })
    expect(await prisma.announcement.findUniqueOrThrow({ where: { id: made.id } })).toMatchObject({
      revision: 1,
    })
    for (const attempt of [
      () => db.announcement.updateMany({ data: { retailerId: other.retailerId } }),
      () => db.announcement.deleteMany(),
      () => db.mailMessage.updateMany({ data: { externalId: 'x' } }),
      () => db.mailMessage.deleteMany(),
      () => db.inbox.updateMany({ data: { connectedAt: new Date(0) } }),
      () => db.inbox.create({ data: { slug: 'x', connectedAt: SEEN } }),
    ]) {
      await expect(attempt()).rejects.toThrow(DENIED)
    }
  })
})

test('SCN-40 a release day comes back as the same day', async () => {
  const stored = await prisma.announcement.findUniqueOrThrow({ where: { id: announcementId } })
  expect(stored.releaseOn?.toISOString().slice(0, 10)).toBe('2027-01-08')
})
