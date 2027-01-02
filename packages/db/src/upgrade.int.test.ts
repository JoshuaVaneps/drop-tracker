import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

// A database as P2 left it, filled, and then upgraded. It has its own name, so other tests do not meet it.
const url = new URL(process.env.MIGRATION_DATABASE_URL ?? 'missing:')
if (!url.pathname.endsWith('_test'))
  throw new Error('Run pnpm test:integration, which prepares the database.')
const NAME = 'drop_tracker_upgrade_test'
const LAST_OF_P2 = '20270101070000_roles_and_row_security'

const folder = path.resolve(import.meta.dirname, '../prisma/migrations')
const migrations = readdirSync(folder)
  .filter((name) => /^\d+_/.test(name))
  .sort()
const connect = async (database: string) => {
  const client = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: database }).href })
  await client.connect()
  return client
}
let admin: pg.Client
let db: pg.Client
// One query per file, which Postgres runs as one transaction, as Prisma does.
const apply = async (names: string[]) => {
  for (const name of names) await db.query(readFileSync(path.join(folder, name, 'migration.sql'), 'utf8'))
}

beforeAll(async () => {
  admin = await connect('postgres')
  await admin.query(`drop database if exists ${NAME} with (force)`)
  await admin.query(`create database ${NAME}`)
  db = await connect(NAME)
})
afterAll(async () => {
  await db.end()
  await admin.query(`drop database if exists ${NAME} with (force)`)
  await admin.end()
})

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const FILL = `
  insert into profiles (id, issuer, cognito_sub) values ('${id(1)}', 'https://issuer.example', 'ada');
  insert into retailers (id, slug, name, domain) values ('${id(2)}', 'example', 'Example Outfitters', 'shop.example');
  insert into sources (id, retailer_id, approved_url, region, mode, min_interval_seconds, parser_version)
    values ('${id(3)}', '${id(2)}', 'https://shop.example/new', 'US', 'HTML', 1800, '1');
  insert into monitors (id, source_id, enabled, interval_seconds, next_due_at) values ('${id(4)}', '${id(3)}', true, 1800, now());
  insert into notification_channels (id, user_id, type, recipient, updated_at)
    values ('${id(5)}', '${id(1)}', 'EMAIL', 'ada' || chr(64) || 'example.com', now());
  insert into watch_rules (id, user_id, monitor_id, channel_id, event_types, sizes, updated_at)
    values ('${id(6)}', '${id(1)}', '${id(4)}', '${id(5)}', '{NEW_PRODUCT,NEW_COLORWAY,RESTOCK}', '{L}', now());
  insert into products (id, retailer_id, region, external_product_id, canonical_url, name, first_seen_at, last_seen_at)
    values ('${id(7)}', '${id(2)}', 'US', 'P1', 'https://shop.example/p/1', 'Example Tee', now(), now());
  insert into colorways (id, product_id, external_color_id, label, first_seen_at, last_seen_at)
    values ('${id(8)}', '${id(7)}', 'C1', 'Ink', now(), now());
  insert into variants (id, colorway_id, external_variant_id, size, availability, price_minor, currency, last_observed_at)
    values ('${id(9)}', '${id(8)}', 'V1', 'L', 'IN_STOCK', 3995, 'USD', now());
  insert into events (id, monitor_id, retailer_id, type, product_id, colorway_id, variant_id, occurred_at, dedupe_key, payload) values
    ('${id(10)}', '${id(4)}', '${id(2)}', 'NEW_PRODUCT', '${id(7)}', null, null, now(), 'a', '{}'),
    ('${id(11)}', '${id(4)}', '${id(2)}', 'NEW_COLORWAY', '${id(7)}', '${id(8)}', null, now(), 'b', '{}'),
    ('${id(12)}', '${id(4)}', '${id(2)}', 'RESTOCK', '${id(7)}', '${id(8)}', '${id(9)}', now(), 'c', '{}');
  insert into notification_deliveries (id, user_id, event_id, channel_id) values ('${id(13)}', '${id(1)}', '${id(12)}', '${id(5)}');
  insert into notification_attempts (delivery_id, attempt_no, started_at) values ('${id(13)}', 1, now());
  insert into test_delivery_requests (user_id, channel_id, expires_at) values ('${id(1)}', '${id(5)}', now());
  insert into manual_scan_requests (operator_id, monitor_id) values ('${id(1)}', '${id(4)}');
  insert into scan_runs (monitor_id, slot_key, started_at, parser_version) values ('${id(4)}', 's', now(), '1');
  insert into monitor_seen values ('${id(4)}', 'PRODUCT', '${id(7)}', now(), now());
  insert into worker_heartbeats values ('w', 'worker', now(), '1', 'ok');`

const tablesNow = async () =>
  (
    await db.query<{ name: string }>(
      "select tablename as name from pg_tables where schemaname = 'public' order by 1",
    )
  ).rows.map((r) => r.name)
const contents = async (tables: string[]) => {
  const all: Record<string, unknown[]> = {}
  for (const name of tables) {
    const { rows } = await db.query<{ row: unknown }>(
      `select to_jsonb(t) as row from ${name} t order by t::text`,
    )
    all[name] = rows.map((r) => r.row)
  }
  return all
}

test('DATA-3 upgrading a filled database keeps every row as it was', async () => {
  const split = migrations.indexOf(LAST_OF_P2) + 1
  expect(split).toBeGreaterThan(0)
  await apply(migrations.slice(0, split))
  await db.query(FILL)
  const tables = await tablesNow()
  const before = await contents(tables)
  // An empty table would prove nothing about its rows.
  expect(tables.filter((name) => before[name]?.length === 0)).toEqual([])

  await apply(migrations.slice(split))
  expect(await contents(tables)).toMatchObject(before)
})
