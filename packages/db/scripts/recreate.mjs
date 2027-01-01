// Empties the test database by making it again. Refuses anything that is not a local test database.
import pg from 'pg'

const url = new URL(process.argv[2] ?? 'missing:')
const name = url.pathname.slice(1)
// Query parameters could name another host, which the driver would prefer.
if (url.hostname !== '127.0.0.1' || url.search || !/^[a-z_]+_test$/.test(name)) {
  console.error('Only a database on 127.0.0.1 whose name ends in _test can be recreated.')
  process.exit(1)
}
url.pathname = '/postgres'
const client = new pg.Client({ connectionString: url.href })
await client.connect()
await client.query(`drop database if exists ${name} with (force)`)
await client.query(`create database ${name}`)
await client.end()
