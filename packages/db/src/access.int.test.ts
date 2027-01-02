import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { insertSample, SAMPLE_ISSUER } from '../scripts/sample.js'
import type { Sample, SampleUser } from '../scripts/sample.js'
import { withActor } from './actor.js'
import { createClient } from './client.js'
import { client, createDatabase } from './database.js'
import { Prisma } from './generated/client.js'

const address = (name: string) => {
  const url = process.env[name]
  if (!url) throw new Error('Run pnpm test:integration, which prepares the database.')
  return url
}
// The owner sets the scene and checks the truth. Everything under test connects as the app does.
const owner = createClient(address('MIGRATION_DATABASE_URL'))
const api = createDatabase(address('API_DATABASE_URL'))
const worker = createDatabase(address('WORKER_DATABASE_URL'))
let sample: Sample

/** Each table that holds people's rows, and how its owner is found. */
const OWNER_OF = {
  profiles: 'id',
  notification_channels: 'user_id',
  watch_rules: 'user_id',
  notification_deliveries: 'user_id',
  notification_attempts: '(select d.user_id from notification_deliveries d where d.id = delivery_id)',
  test_delivery_requests: 'user_id',
  manual_scan_requests: 'operator_id',
} as const
const TABLES = Object.entries(OWNER_OF)

const as = (user: SampleUser, roles = ['USER', 'OPERATOR']) => ({
  issuer: SAMPLE_ISSUER,
  subject: user.subject,
  roles,
})
const DENIED = /permission denied/
const POLICY = /row-level security/

beforeAll(async () => {
  sample = await insertSample(owner.prisma, randomUUID())
  for (const user of [sample.ada, sample.ben]) {
    const startedAt = new Date()
    await owner.prisma.notificationAttempt.create({
      data: { deliveryId: user.deliveryId, attemptNo: 1, startedAt },
    })
    await owner.prisma.testDeliveryRequest.create({
      data: { userId: user.id, channelId: user.channelId, expiresAt: startedAt },
    })
    await owner.prisma.manualScanRequest.create({
      data: { operatorId: user.id, monitorId: sample.monitorId },
    })
  }
})
afterAll(async () => {
  await Promise.all([owner.close(), api.close(), worker.close()])
})

describe("SCN-29 the API's database role sees one person at a time", () => {
  test.each(TABLES)('reading %s with no filter returns only their own rows', async (table, ownerColumn) => {
    const everyone = Prisma.sql`select ${Prisma.raw(ownerColumn)} as owner from ${Prisma.raw(table)}`
    const mine = await withActor(api, as(sample.ada), (tx) =>
      tx[client].$queryRaw<{ owner: string }[]>(everyone),
    )
    expect(mine.map((r) => r.owner)).toEqual([sample.ada.id])

    // The other person's row is really there, so an empty table cannot make this pass.
    const all = await owner.prisma.$queryRaw<{ owner: string }[]>(everyone)
    expect(all.map((r) => r.owner)).toContain(sample.ben.id)
  })

  test.each(TABLES)('reading %s with no actor returns nothing', async (table) => {
    const rows = await api[client].$queryRaw(Prisma.sql`select 1 from ${Prisma.raw(table)}`)
    expect(rows).toEqual([])
  })

  test("changing or deleting another person's rows by id does nothing", async () => {
    const { ruleId, channelId, id } = sample.ben
    const changed = await withActor(api, as(sample.ada), async (tx) => [
      await tx[client].watchRule.updateMany({ where: { id: ruleId }, data: { enabled: false } }),
      await tx[client].watchRule.deleteMany({ where: { id: ruleId } }),
      await tx[client].notificationChannel.updateMany({ where: { id: channelId }, data: { enabled: false } }),
      await tx[client].notificationChannel.deleteMany({ where: { id: channelId } }),
      await tx[client].profile.updateMany({ where: { id }, data: { timezone: 'UTC' } }),
    ])
    expect(changed.map((c) => c.count)).toEqual([0, 0, 0, 0, 0])
    const rule = await owner.prisma.watchRule.findUniqueOrThrow({ where: { id: ruleId } })
    expect(rule.enabled).toBe(true)
  })

  test('rows cannot be created for, or given to, another person', async () => {
    const { ada, ben } = sample
    const attempts = [
      (tx: Prisma.TransactionClient) =>
        tx.notificationChannel.create({
          data: { userId: ben.id, type: 'EMAIL', recipient: 'x@example.com' },
        }),
      (tx: Prisma.TransactionClient) =>
        tx.watchRule.create({
          data: {
            userId: ben.id,
            monitorId: sample.monitorId,
            channelId: ben.channelId,
            eventTypes: ['RESTOCK'],
          },
        }),
      (tx: Prisma.TransactionClient) =>
        tx.testDeliveryRequest.create({
          data: { userId: ben.id, channelId: ben.channelId, expiresAt: new Date() },
        }),
      (tx: Prisma.TransactionClient) =>
        tx.manualScanRequest.create({ data: { operatorId: ben.id, monitorId: sample.monitorId } }),
      (tx: Prisma.TransactionClient) =>
        tx.watchRule.updateMany({
          where: { id: ada.ruleId },
          data: { userId: ben.id, channelId: ben.channelId },
        }),
      (tx: Prisma.TransactionClient) =>
        tx.profile.createMany({ data: { issuer: SAMPLE_ISSUER, cognitoSub: `made-up-${randomUUID()}` } }),
    ]
    for (const attempt of attempts) {
      await expect(withActor<unknown>(api, as(ada), (tx) => attempt(tx[client]))).rejects.toThrow(POLICY)
    }
  })

  test('their own rows can be created, changed and deleted', async () => {
    const rule = await withActor(api, as(sample.ada), async (tx) => {
      const channel = await tx[client].notificationChannel.create({
        data: { userId: tx.userId, type: 'EMAIL', recipient: 'second@example.com' },
      })
      const made = await tx[client].watchRule.create({
        data: {
          userId: tx.userId,
          monitorId: sample.monitorId,
          channelId: channel.id,
          eventTypes: ['RESTOCK'],
        },
      })
      await tx[client].watchRule.update({ where: { id: made.id }, data: { sizes: ['L'] } })
      return made
    })
    const stored = await owner.prisma.watchRule.findUniqueOrThrow({ where: { id: rule.id } })
    expect([stored.userId, stored.sizes]).toEqual([sample.ada.id, ['L']])
    await withActor(api, as(sample.ada), async (tx) => {
      await tx[client].watchRule.delete({ where: { id: rule.id } })
      await tx[client].notificationChannel.delete({ where: { id: rule.channelId } })
    })
    expect(await owner.prisma.watchRule.count({ where: { id: rule.id } })).toBe(0)
  })
})

describe('ARCH-5 withActor()', () => {
  test('leaves nothing behind for the next query on the same connection', async () => {
    const single = createDatabase(address('API_DATABASE_URL'), { maxConnections: 1 })
    try {
      const pid = Prisma.sql`select pg_backend_pid() as pid`
      const during = await withActor(single, as(sample.ada), (tx) =>
        tx[client].$queryRaw<{ pid: number }[]>(pid),
      )
      const after = await single[client].$queryRaw<{ pid: number }[]>(pid)
      expect(after).toEqual(during) // the same connection, or the test proves nothing
      expect(await single[client].watchRule.count()).toBe(0)
      const next = await withActor(single, as(sample.ben), (tx) => tx[client].watchRule.findMany())
      expect(next.map((r) => r.userId)).toEqual([sample.ben.id])
    } finally {
      await single.close()
    }
  })

  test('a query that hangs is stopped, and its connection goes back clean', { timeout: 40_000 }, async () => {
    const single = createDatabase(address('API_DATABASE_URL'), { maxConnections: 1 })
    try {
      const hang = withActor(single, as(sample.ada), async (tx) => {
        await tx[client].watchRule.update({ where: { id: sample.ada.ruleId }, data: { sizes: ['XS'] } })
        await tx[client].$queryRaw`select pg_sleep(18)::text`
      })
      await expect(hang).rejects.toThrow()
      // Still inside Ada's transaction, this would count her rule, and Ben's commit would save her failed change.
      expect(await single[client].watchRule.count()).toBe(0)
      await withActor(single, as(sample.ben), (tx) => tx[client].watchRule.count())
      const rule = await owner.prisma.watchRule.findUniqueOrThrow({ where: { id: sample.ada.ruleId } })
      expect(rule.sizes).not.toEqual(['XS'])
    } finally {
      await single.close()
    }
  })

  test('makes one profile for a new person, even when their first requests arrive together', async () => {
    const actor = { issuer: SAMPLE_ISSUER, subject: `new-${randomUUID()}`, roles: [] }
    const ids = await Promise.all(
      Array.from({ length: 5 }, () => withActor(api, actor, (tx) => Promise.resolve(tx.userId))),
    )
    expect(new Set(ids).size).toBe(1)
    expect(await owner.prisma.profile.count({ where: { cognitoSub: actor.subject } })).toBe(1)
  })

  test('treats the same subject from another issuer as another person', async () => {
    const other = { ...as(sample.ada), issuer: 'https://other.example' }
    const seen = await withActor(api, other, (tx) => tx[client].watchRule.count())
    expect(seen).toBe(0)
  })

  test('keeps the two apart in the database itself, not only in the lookup', async () => {
    const twin = { issuer: 'https://twin.example', cognitoSub: sample.ada.subject }
    await owner.prisma.profile.create({ data: twin })
    const seen = await withActor(api, as(sample.ada), (tx) => tx[client].profile.findMany())
    expect(seen.map((p) => p.id)).toEqual([sample.ada.id])
  })

  test('undoes everything when the work fails', async () => {
    const work = withActor(api, as(sample.ada), async (tx) => {
      await tx[client].watchRule.update({ where: { id: sample.ada.ruleId }, data: { enabled: false } })
      throw new Error('stop')
    })
    await expect(work).rejects.toThrow('stop')
    const rule = await owner.prisma.watchRule.findUniqueOrThrow({ where: { id: sample.ada.ruleId } })
    expect(rule.enabled).toBe(true)
  })

  test.each([
    ['issuer', { issuer: '', subject: 'x', roles: [] }],
    ['subject', { issuer: 'x', subject: '', roles: [] }],
  ])('refuses an actor with no %s', async (_, actor) => {
    await expect(withActor(api, actor, () => Promise.resolve(1))).rejects.toThrow(/needs an issuer/)
  })
})

describe('BE-01 each database role can do its job and no more', () => {
  const ROLES = ['drop_tracker_api', 'drop_tracker_worker']

  test('the app connects as those roles, not as the owner', async () => {
    const who = Prisma.sql`select current_user::text as name`
    const names = await Promise.all([api, worker].map((d) => d[client].$queryRaw<{ name: string }[]>(who)))
    expect(names.flat().map((r) => r.name)).toEqual(ROLES)
  })

  test('neither role is powerful, belongs to another role, or owns anything', async () => {
    const rows = await owner.prisma.$queryRaw`
      select rolname::text as name,
        rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication as powerful,
        exists (select from pg_auth_members m where m.member = r.oid) as member,
        exists (select from pg_class c where c.relowner = r.oid) as owner
      from pg_roles r where rolname::text = any(${ROLES}) order by 1`
    expect(rows).toEqual(ROLES.map((name) => ({ name, powerful: false, member: false, owner: false })))
  })

  test('every table with a person in it has forced row-level security, including any added later', async () => {
    const rows = await owner.prisma.$queryRaw<{ name: string; secured: boolean }[]>`
      select c.relname::text as name, c.relrowsecurity and c.relforcerowsecurity as secured
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and (
        c.relname in ('profiles', 'notification_attempts') or exists (
          select from pg_attribute a where a.attrelid = c.oid and a.attname in ('user_id', 'operator_id')
        ))
      order by 1`
    expect(rows).toEqual(
      Object.keys(OWNER_OF)
        .sort()
        .map((name) => ({ name, secured: true })),
    )
  })

  test('the grants are exactly these', async () => {
    const rows = await owner.prisma.$queryRaw<{ role: string; table: string; can: string }[]>`
      select r.rolname::text as role, c.relname::text as table, string_agg(
        p.name || case when has_table_privilege(r.oid, c.oid, p.name) then '' else '*' end, ' ' order by p.place
      ) as can
      from pg_roles r, pg_class c, (values ('SELECT', 1), ('INSERT', 2), ('UPDATE', 3), ('DELETE', 4)) p(name, place)
      where r.rolname::text = any(${ROLES}) and c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
        and (has_table_privilege(r.oid, c.oid, p.name)
          or p.name <> 'DELETE' and has_any_column_privilege(r.oid, c.oid, p.name))
      group by 1, 2 order by 1, 2`
    const grants = (role: string) =>
      Object.fromEntries(rows.filter((r) => r.role === role).map((r) => [r.table, r.can]))
    // A star means some columns only.
    expect(grants('drop_tracker_api')).toEqual({
      announcements: 'SELECT*',
      colorways: 'SELECT',
      events: 'SELECT',
      manual_scan_requests: 'SELECT INSERT*',
      monitors: 'SELECT',
      notification_attempts: 'SELECT',
      notification_channels: 'SELECT INSERT* UPDATE* DELETE',
      notification_deliveries: 'SELECT',
      products: 'SELECT',
      profiles: 'SELECT INSERT* UPDATE*',
      retailers: 'SELECT',
      sources: 'SELECT',
      test_delivery_requests: 'SELECT INSERT*',
      variants: 'SELECT',
      watch_rules: 'SELECT INSERT UPDATE DELETE',
    })
    expect(grants('drop_tracker_worker')).toEqual({
      announcements: 'SELECT INSERT UPDATE*',
      colorways: 'SELECT INSERT UPDATE',
      events: 'SELECT INSERT',
      inboxes: 'SELECT UPDATE*',
      mail_messages: 'SELECT INSERT UPDATE*',
      manual_scan_requests: 'SELECT UPDATE*',
      monitor_seen: 'SELECT INSERT UPDATE',
      monitors: 'SELECT UPDATE*',
      notification_attempts: 'SELECT INSERT UPDATE*',
      notification_channels: 'SELECT',
      notification_deliveries: 'SELECT INSERT UPDATE*',
      products: 'SELECT INSERT UPDATE',
      retailers: 'SELECT',
      scan_runs: 'SELECT INSERT UPDATE',
      sources: 'SELECT',
      test_delivery_requests: 'SELECT UPDATE*',
      variants: 'SELECT INSERT UPDATE',
      watch_rules: 'SELECT',
      worker_heartbeats: 'SELECT INSERT UPDATE',
    })
  })

  test('the API cannot mark an address as verified, or change a verified one', async () => {
    const where = { id: sample.ada.channelId }
    for (const data of [{ verifiedAt: new Date() }, { recipient: 'other@example.com' }]) {
      const change = withActor(api, as(sample.ada), (tx) =>
        tx[client].notificationChannel.update({ where, data }),
      )
      await expect(change).rejects.toThrow(DENIED)
    }
  })

  test('the API cannot make an event or a delivery', async () => {
    const change = withActor(api, as(sample.ada), (tx) =>
      tx[client].notificationDelivery.updateMany({ data: { state: 'SENT' } }),
    )
    await expect(change).rejects.toThrow(DENIED)
    await expect(api[client].event.deleteMany()).rejects.toThrow(DENIED)
  })

  test('only an operator can ask for a scan, or see those they asked for', async () => {
    const data = { operatorId: sample.ada.id, monitorId: sample.monitorId }
    for (const roles of [[], ['USER'], ['operator']]) {
      const ada = as(sample.ada, roles)
      const ask = withActor(api, ada, (tx) => tx[client].manualScanRequest.create({ data }))
      await expect(ask).rejects.toThrow(POLICY)
      expect(await withActor(api, ada, (tx) => tx[client].manualScanRequest.count())).toBe(0)
    }
    const made = await withActor(api, as(sample.ada, ['OPERATOR']), (tx) =>
      tx[client].manualScanRequest.create({ data }),
    )
    await owner.prisma.manualScanRequest.delete({ where: { id: made.id } })
  })

  test('a request starts now and unanswered, whatever the API says', async () => {
    const { id, channelId } = sample.ada
    const testSend = { userId: id, channelId, expiresAt: new Date() }
    const scan = { operatorId: id, monitorId: sample.monitorId }
    const longAgo = new Date('2020-01-01')
    const ok = await withActor(api, as(sample.ada), (tx) =>
      tx[client].testDeliveryRequest.create({ data: testSend }),
    )
    await owner.prisma.testDeliveryRequest.delete({ where: { id: ok.id } })

    const refused = [
      (tx: Prisma.TransactionClient) =>
        tx.testDeliveryRequest.create({ data: { ...testSend, state: 'SENT' } }),
      (tx: Prisma.TransactionClient) =>
        tx.testDeliveryRequest.create({ data: { ...testSend, createdAt: longAgo } }),
      (tx: Prisma.TransactionClient) =>
        tx.testDeliveryRequest.create({ data: { ...testSend, providerId: 'forged' } }),
      (tx: Prisma.TransactionClient) => tx.manualScanRequest.create({ data: { ...scan, status: 'DONE' } }),
      (tx: Prisma.TransactionClient) =>
        tx.manualScanRequest.create({ data: { ...scan, requestedAt: longAgo } }),
      (tx: Prisma.TransactionClient) => tx.manualScanRequest.create({ data: { ...scan, result: 'forged' } }),
    ]
    for (const attempt of refused) {
      await expect(withActor<unknown>(api, as(sample.ada), (tx) => attempt(tx[client]))).rejects.toThrow(
        /row-level security|permission denied/,
      )
    }
  })

  test.each(TABLES.filter(([table]) => table !== 'profiles'))(
    "the worker sees everyone's rows in %s",
    async (table, ownerColumn) => {
      const rows = await worker[client].$queryRaw<{ owner: string }[]>(
        Prisma.sql`select ${Prisma.raw(ownerColumn)} as owner from ${Prisma.raw(table)}`,
      )
      expect(rows.map((r) => r.owner)).toEqual(expect.arrayContaining([sample.ada.id, sample.ben.id]))
    },
  )

  test('the worker can send and record, and cannot hand a message to another person', async () => {
    const { ada, ben } = sample
    const delivery = { where: { id: ada.deliveryId } }
    const undo = new Error('undo')
    const work = worker[client].$transaction(async (tx) => {
      const attempt = { deliveryId: ada.deliveryId, attemptNo: 2, startedAt: new Date() }
      const { id } = await tx.notificationAttempt.create({ data: attempt })
      const changed = [
        await tx.notificationAttempt.updateMany({ where: { id }, data: { outcome: 'ACCEPTED' } }),
        await tx.notificationDelivery.updateMany({ ...delivery, data: { attemptCount: 2, lastError: 'x' } }),
        await tx.testDeliveryRequest.updateMany({ where: { userId: ada.id }, data: { providerId: 'x' } }),
        await tx.manualScanRequest.updateMany({ where: { operatorId: ada.id }, data: { result: 'x' } }),
      ]
      expect(changed.map((c) => c.count)).toEqual([1, 1, 1, 1])
      throw undo
    })
    await expect(work).rejects.toThrow(undo)

    const handOver = { userId: ben.id, channelId: ben.channelId }
    const scans = { operatorId: ben.id }
    await expect(
      worker[client].notificationDelivery.updateMany({ ...delivery, data: handOver }),
    ).rejects.toThrow(DENIED)
    await expect(worker[client].testDeliveryRequest.updateMany({ data: handOver })).rejects.toThrow(DENIED)
    await expect(worker[client].manualScanRequest.updateMany({ data: scans })).rejects.toThrow(DENIED)
  })

  test("the worker reads everyone's rules, but not who they are, and changes none", async () => {
    const rules = await worker[client].watchRule.findMany({ where: { monitorId: sample.monitorId } })
    expect(rules.map((r) => r.userId).sort()).toEqual([sample.ada.id, sample.ben.id].sort())
    await expect(worker[client].profile.findMany()).rejects.toThrow(DENIED)
    await expect(worker[client].watchRule.updateMany({ data: { enabled: false } })).rejects.toThrow(DENIED)
  })

  test('neither can change the structure or read the migration history', async () => {
    for (const database of [api, worker]) {
      await expect(database[client].$executeRaw`create table public.extra (id int)`).rejects.toThrow(DENIED)
      await expect(
        database[client].$executeRaw`alter table watch_rules disable row level security`,
      ).rejects.toThrow(/must be owner/)
      await expect(database[client].$queryRaw`select * from _prisma_migrations`).rejects.toThrow(DENIED)
    }
  })
})
