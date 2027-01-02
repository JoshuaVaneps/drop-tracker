import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { insertSample } from '../scripts/sample.js'
import type { Sample } from '../scripts/sample.js'
import { createClient } from './client.js'

// pnpm test:integration makes this database again and migrates it before the tests start.
const url = process.env.MIGRATION_DATABASE_URL
if (!url) throw new Error('Run pnpm test:integration, which prepares the database.')
const { prisma, close } = createClient(url)
let sample: Sample

beforeAll(async () => {
  sample = await insertSample(prisma, randomUUID())
})
afterAll(close)

const folder = path.resolve(import.meta.dirname, '..')
const prismaCli = (...args: string[]) =>
  promisify(execFile)(process.execPath, ['node_modules/prisma/build/index.js', ...args], { cwd: folder })

describe('BE-01 migrations', () => {
  test('have nothing left to do on a migrated database', { timeout: 30_000 }, async () => {
    expect((await prismaCli('migrate', 'deploy')).stdout).toContain('No pending migrations')
  })

  test('build exactly what the schema file describes', { timeout: 30_000 }, async () => {
    // --exit-code makes a difference an error, which would reject.
    const args = ['migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma']
    expect((await prismaCli(...args, '--exit-code')).stdout).toContain('No difference detected')
  })

  test('create the partial indexes that Prisma cannot describe', async () => {
    const rows = await prisma.$queryRaw<{ name: string; rule: string }[]>`
      select indexname as name, split_part(indexdef, ' USING btree ', 2) as rule
      from pg_indexes where schemaname = 'public' and indexdef like '% WHERE %'`
    expect(Object.fromEntries(rows.map((r) => [r.name, r.rule]))).toEqual({
      monitors_due_idx: '(next_due_at) WHERE enabled',
      notification_deliveries_due_idx: `(next_attempt_at) WHERE (state = 'PENDING'::"DeliveryState")`,
      test_delivery_requests_due_idx: `(created_at) WHERE (state = 'PENDING'::"DeliveryState")`,
    })
  })

  test('create exactly these checks, which the drift check cannot see', async () => {
    const rows = await prisma.$queryRaw<{ name: string; rule: string }[]>`
      select conname as name, pg_get_constraintdef(oid) as rule
      from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace`
    const lease = 'CHECK (((lease_token IS NULL) = (lease_until IS NULL)))'
    expect(Object.fromEntries(rows.map((r) => [r.name, r.rule.replace(/\s+/g, ' ')]))).toEqual({
      announcements_address_check:
        "CHECK (((product_url ~ '^https://[^/?#@[:space:]]+([/?#][^[:space:]]*)?$'::text) AND (char_length(product_url) <= 2048) AND " +
        "(page_url ~ '^https://[^/?#@[:space:]]+([/?#][^[:space:]]*)?$'::text) AND (char_length(page_url) <= 2048)))",
      announcements_order_check: 'CHECK ((first_announced_at <= last_announced_at))',
      announcements_percent_check: 'CHECK (((sale_percent_off >= 1) AND (sale_percent_off <= 99)))',
      announcements_release_check:
        `CHECK ((((release_precision = 'TIME'::"ReleasePrecision") = (release_at IS NOT NULL)) AND ` +
        `((release_precision = 'DAY'::"ReleasePrecision") = (release_on IS NOT NULL)) AND ` +
        `((release_precision = 'UNKNOWN'::"ReleasePrecision") OR (release_words IS NOT NULL))))`,
      announcements_revision_check: 'CHECK ((revision >= 0))',
      announcements_sale_check:
        `CHECK ((((kind = 'SALE'::"AnnouncementKind") = (sale_up_to IS NOT NULL)) AND ` +
        `((kind = 'SALE'::"AnnouncementKind") = (sale_members_only IS NOT NULL)) AND ` +
        `((kind = 'SALE'::"AnnouncementKind") OR (sale_percent_off IS NULL))))`,
      announcements_text_check:
        'CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 200)) AND ' +
        '((char_length(release_words) >= 1) AND (char_length(release_words) <= 200))))',
      events_announcement_kind_check:
        'CHECK ((NOT (announcement_kind IS DISTINCT FROM CASE type ' +
        `WHEN 'DROP_ANNOUNCED'::"EventType" THEN 'DROP'::"AnnouncementKind" ` +
        `WHEN 'RESTOCK_ANNOUNCED'::"EventType" THEN 'RESTOCK'::"AnnouncementKind" ` +
        `WHEN 'SALE_ANNOUNCED'::"EventType" THEN 'SALE'::"AnnouncementKind" ` +
        'ELSE NULL::"AnnouncementKind" END)))',
      events_colorway_product_check: 'CHECK (((colorway_id IS NULL) OR (product_id IS NOT NULL)))',
      events_one_subject_check: 'CHECK ((num_nonnulls(product_id, announcement_id) = 1))',
      events_subject_check:
        `CHECK ( CASE type WHEN 'NEW_PRODUCT'::"EventType" THEN (product_id IS NOT NULL) ` +
        `WHEN 'NEW_COLORWAY'::"EventType" THEN (colorway_id IS NOT NULL) ` +
        `WHEN 'RESTOCK'::"EventType" THEN (variant_id IS NOT NULL) ELSE (announcement_id IS NOT NULL) END)`,
      events_variant_colorway_check: 'CHECK (((variant_id IS NULL) OR (colorway_id IS NOT NULL)))',
      inboxes_position_check: 'CHECK (("position" ~ \'^[A-Za-z0-9_-]{1,64}$\'::text))',
      inboxes_slug_check: "CHECK (((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (char_length(slug) <= 60)))",
      mail_messages_external_id_check: "CHECK ((external_id ~ '^[A-Za-z0-9_-]{1,64}$'::text))",
      mail_messages_parser_version_check: "CHECK ((parser_version ~ '^[A-Za-z0-9._-]{1,32}$'::text))",
      mail_messages_retailer_check:
        `CHECK ((((outcome = 'IGNORED'::"MailOutcome") = (retailer_id IS NULL)) AND ` +
        `((outcome = 'IGNORED'::"MailOutcome") = (parser_version IS NULL))))`,
      monitors_due_check: 'CHECK (((NOT enabled) OR (next_due_at IS NOT NULL)))',
      monitors_interval_check: 'CHECK ((interval_seconds >= 60))',
      monitors_lease_check: lease,
      notification_attempts_number_check: 'CHECK ((attempt_no >= 1))',
      notification_deliveries_attempts_check: 'CHECK ((attempt_count >= 0))',
      notification_deliveries_due_check: `CHECK (((state <> 'PENDING'::"DeliveryState") OR (next_attempt_at IS NOT NULL)))`,
      notification_deliveries_lease_check: lease,
      sources_approval_check: 'CHECK (((NOT active) OR (policy_checked_at IS NOT NULL)))',
      sources_interval_check: 'CHECK ((min_interval_seconds >= 60))',
      test_delivery_requests_lease_check: lease,
      variants_currency_check: "CHECK ((currency ~ '^[A-Z]{3}$'::text))",
      variants_price_check: 'CHECK (((price_minor >= 0) AND ((price_minor IS NULL) = (currency IS NULL))))',
      variants_revision_check: 'CHECK ((availability_revision >= 0))',
      watch_rules_event_types_check: 'CHECK (((event_types IS NOT NULL) AND (cardinality(event_types) > 0)))',
      watch_rules_filters_check:
        'CHECK (((categories IS NOT NULL) AND (sizes IS NOT NULL) AND (colors IS NOT NULL)))',
      watch_rules_target_check: 'CHECK ((num_nonnulls(retailer_id, monitor_id) = 1))',
    })
  })
})

const UNIQUE = 'P2002'
const FOREIGN_KEY = 'P2003'
const seen = new Date('2027-01-01T12:00:00Z')

describe('BE-01 the database refuses a duplicate', () => {
  test('product, in the same shop and region', async () => {
    const { retailerId, region, externalProductId, name, canonicalUrl } =
      await prisma.product.findUniqueOrThrow({
        where: { id: sample.productId },
      })
    const copy = {
      retailerId,
      region,
      externalProductId,
      name,
      canonicalUrl,
      firstSeenAt: seen,
      lastSeenAt: seen,
    }
    await expect(prisma.product.create({ data: copy })).rejects.toMatchObject({ code: UNIQUE })
    await expect(prisma.product.create({ data: { ...copy, region: 'CA' } })).resolves.toBeDefined()
  })

  test('color of a product', async () => {
    const data = {
      productId: sample.productId,
      externalColorId: 'C01',
      label: 'x',
      firstSeenAt: seen,
      lastSeenAt: seen,
    }
    await expect(prisma.colorway.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('variant of a color', async () => {
    const { externalVariantId } = await prisma.variant.findUniqueOrThrow({ where: { id: sample.variantId } })
    const data = { colorwayId: sample.colorwayId, externalVariantId, lastObservedAt: seen }
    await expect(prisma.variant.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('event, which is the last guard against a duplicate alert', async () => {
    const { dedupeKey } = await prisma.event.findUniqueOrThrow({ where: { id: sample.eventId } })
    const data = {
      dedupeKey,
      monitorId: sample.monitorId,
      retailerId: sample.retailerId,
      productId: sample.productId,
      colorwayId: sample.colorwayId,
      variantId: sample.variantId,
      type: 'RESTOCK' as const,
      occurredAt: new Date(),
      payload: {},
    }
    await expect(prisma.event.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('delivery of one event to one person on one channel', async () => {
    const data = { eventId: sample.eventId, userId: sample.ada.id, channelId: sample.ada.channelId }
    await expect(prisma.notificationDelivery.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('attempt number for a delivery', async () => {
    const data = { deliveryId: sample.ada.deliveryId, attemptNo: 1, startedAt: seen }
    await prisma.notificationAttempt.create({ data })
    await expect(prisma.notificationAttempt.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('scan of one time slot', async () => {
    const data = { monitorId: sample.monitorId, slotKey: 'slot', startedAt: seen, parserVersion: '1' }
    await prisma.scanRun.create({ data })
    await expect(prisma.scanRun.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('sighting of one item by one monitor', async () => {
    const data = {
      monitorId: sample.monitorId,
      subjectType: 'PRODUCT' as const,
      subjectId: sample.productId,
      firstSeenAt: seen,
      lastSeenAt: seen,
    }
    await prisma.monitorSeen.create({ data })
    await expect(prisma.monitorSeen.create({ data })).rejects.toMatchObject({ code: UNIQUE })
  })

  test('monitor, source, shop, channel or person', async () => {
    const { sourceId } = await prisma.monitor.findUniqueOrThrow({ where: { id: sample.monitorId } })
    const source = await prisma.source.findUniqueOrThrow({ where: { id: sourceId }, omit: { id: true } })
    const shop = await prisma.retailer.findUniqueOrThrow({
      where: { id: sample.retailerId },
      omit: { id: true },
    })
    const person = await prisma.profile.findUniqueOrThrow({
      where: { id: sample.ada.id },
      omit: { id: true },
    })
    const channel = { userId: sample.ada.id, type: 'EMAIL' as const, recipient: 'ada@example.com' }
    for (const attempt of [
      () => prisma.monitor.create({ data: { sourceId, intervalSeconds: 1_800 } }),
      () => prisma.source.create({ data: source }),
      () => prisma.retailer.create({ data: shop }),
      () => prisma.profile.create({ data: person }),
      () => prisma.notificationChannel.create({ data: channel }),
      () => prisma.notificationChannel.create({ data: { ...channel, recipient: 'Ada@Example.com' } }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: UNIQUE })
    }
  })
})

describe('BE-01 the database refuses bad values', () => {
  const variant = (data: object) => prisma.variant.update({ where: { id: sample.variantId }, data })
  const monitor = (data: object) => prisma.monitor.update({ where: { id: sample.monitorId }, data })

  test.each([
    ['a negative price', () => variant({ priceMinor: -1 })],
    ['a price with no currency', () => variant({ currency: null })],
    ['a currency that is not a code', () => variant({ currency: 'us$' })],
    ['a scan interval under a minute', () => monitor({ intervalSeconds: 59 })],
    ['half a lease', () => monitor({ leaseToken: randomUUID() })],
    ['an enabled monitor that is never due', () => monitor({ enabled: true, nextDueAt: null })],
    [
      'a pending delivery that is never due',
      () =>
        prisma.notificationDelivery.update({
          where: { id: sample.ada.deliveryId },
          data: { nextAttemptAt: null },
        }),
    ],
    [
      'an event that names a variant but not its color',
      () => prisma.event.update({ where: { id: sample.eventId }, data: { variantId: sample.variantId } }),
    ],
    [
      'a rule that watches for nothing',
      () => prisma.watchRule.update({ where: { id: sample.ada.ruleId }, data: { eventTypes: [] } }),
    ],
    [
      'a new-color event that names no color',
      () => prisma.event.update({ where: { id: sample.eventId }, data: { type: 'NEW_COLORWAY' } }),
    ],
    [
      'a restock event that names no variant',
      () => prisma.event.update({ where: { id: sample.eventId }, data: { type: 'RESTOCK' } }),
    ],
  ])('%s', async (_, attempt) => {
    await expect(attempt()).rejects.toThrow(/check constraint|_check/i)
  })
})

test('SCN-48 a website cannot be switched on before its approval is recorded', async () => {
  const { sourceId: id } = await prisma.monitor.findUniqueOrThrow({ where: { id: sample.monitorId } })
  const change = (data: object) => prisma.source.update({ where: { id }, data })
  await expect(change({ active: true })).rejects.toThrow(/sources_approval_check/)
  await expect(change({ active: true, policyCheckedAt: seen })).resolves.toBeDefined()
  await expect(change({ policyCheckedAt: null })).rejects.toThrow(/sources_approval_check/)
  await change({ active: false, policyCheckedAt: null })
})

describe('BE-01 rows that belong together', () => {
  test('an event cannot mix shops, products, colors and variants', async () => {
    const other = await insertSample(prisma, randomUUID())
    const change = (data: object) => prisma.event.update({ where: { id: sample.eventId }, data })
    const { colorwayId, variantId } = sample
    for (const mixed of [
      { retailerId: other.retailerId },
      { productId: other.productId },
      { colorwayId: other.colorwayId },
      { colorwayId, variantId: other.variantId },
    ]) {
      await expect(change(mixed)).rejects.toMatchObject({ code: FOREIGN_KEY })
    }
    await expect(change({ colorwayId, variantId })).resolves.toBeDefined()
  })

  test('a new delivery is due at once', async () => {
    const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
      where: { id: sample.ada.deliveryId },
    })
    // The two times are filled in one after the other, so they can differ by a few milliseconds.
    const wait = Number(delivery.nextAttemptAt) - Number(delivery.createdAt)
    expect(Math.abs(wait)).toBeLessThan(1_000)
  })
})

describe('SCN-30 a channel stays with its owner', () => {
  test("a rule cannot use another person's channel", async () => {
    const change = prisma.watchRule.update({
      where: { id: sample.ada.ruleId },
      data: { channelId: sample.ben.channelId },
    })
    await expect(change).rejects.toMatchObject({ code: FOREIGN_KEY })
  })

  test('nor can a delivery or a test message', async () => {
    const mixed = { userId: sample.ada.id, channelId: sample.ben.channelId }
    const delivery = prisma.notificationDelivery.create({ data: { ...mixed, eventId: sample.eventId } })
    await expect(delivery).rejects.toMatchObject({ code: FOREIGN_KEY })
    const request = prisma.testDeliveryRequest.create({ data: { ...mixed, expiresAt: seen } })
    await expect(request).rejects.toMatchObject({ code: FOREIGN_KEY })
  })
})

describe('BE-01 column types', () => {
  test('every price is a whole number and every time has a time zone', async () => {
    const columns = await prisma.$queryRaw<{ name: string; type: string }[]>`
      select table_name || '.' || column_name as name, data_type as type
      from information_schema.columns
      where table_schema = 'public' and table_name <> '_prisma_migrations'`
    const typesOf = (pick: RegExp) => [
      ...new Set(columns.filter((c) => pick.test(c.name)).map((c) => c.type)),
    ]
    expect(typesOf(/_minor$/)).toEqual(['integer'])
    expect(typesOf(/(_at|_until)$/)).toEqual(['timestamp with time zone'])
    const inexact = columns.filter((c) =>
      /^(date|timestamp without|time |real|double|numeric|money)/.test(c.type),
    )
    // The one date without a time: a release day, which stays the same day in every time zone (SCN-40).
    expect(inexact.map((c) => c.name)).toEqual(['announcements.release_on'])
  })

  test('deleting a person removes what is theirs and nothing else', async () => {
    const other = await insertSample(prisma, randomUUID())
    const scan = await prisma.manualScanRequest.create({
      data: { operatorId: other.ada.id, monitorId: other.monitorId },
    })
    await prisma.profile.delete({ where: { id: other.ada.id } })
    const left = { where: { userId: other.ada.id } }
    expect(await prisma.watchRule.count(left)).toBe(0)
    expect(await prisma.notificationDelivery.count(left)).toBe(0)
    expect(await prisma.watchRule.count({ where: { userId: other.ben.id } })).toBe(1)
    expect(await prisma.event.count({ where: { id: other.eventId } })).toBe(1)
    // What an operator did stays on record, without saying who it was.
    const kept = await prisma.manualScanRequest.findUniqueOrThrow({ where: { id: scan.id } })
    expect(kept.operatorId).toBeNull()
  })
})
