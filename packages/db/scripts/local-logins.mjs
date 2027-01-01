// Lets the app's two database roles sign in, with a password that only ever protects a database on this machine.
// A cloud environment does the same with a generated secret (P12).
import pg from 'pg'

const url = new URL(process.argv[2] ?? 'missing:')
// Query parameters could name another host, which the driver would prefer.
if (url.hostname !== '127.0.0.1' || url.search) {
  console.error('Only a database on 127.0.0.1 gets the local password.')
  process.exit(1)
}
const client = new pg.Client({ connectionString: url.href })
await client.connect()
for (const role of ['drop_tracker_api', 'drop_tracker_worker']) {
  await client.query(`alter role ${role} login password 'local-only'`)
}
await client.end()
