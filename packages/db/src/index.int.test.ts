import { once } from 'node:events'
import { connect, createServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { expect, test } from 'vitest'
import { createDatabase } from './index.js'

test('P1-01 the database answers when it is running', async () => {
  const url = process.env.API_DATABASE_URL
  if (!url) throw new Error('Run pnpm test:integration, which sets API_DATABASE_URL.')
  const database = createDatabase(url)
  expect(await database.isUp()).toBe(true)
  await database.close()
})

test('P1-01 a database that is not there is reported as down, not thrown', async () => {
  const database = createDatabase('postgresql://nobody:nothing@127.0.0.1:1/none')
  expect(await database.isUp()).toBe(false)
  await database.close()
})

// What Postgres sends to say "you are signed in" and "ready for a query".
const WELCOME = Buffer.from('R\0\0\0\x08\0\0\0\0Z\0\0\0\x05I', 'latin1')

test.each([
  ['accepts a connection and says nothing', undefined],
  ['signs in and never answers a query', WELCOME],
])('P1-01 a server that %s is down, and holds one connection', { timeout: 15_000 }, async (_, greeting) => {
  const sockets: Socket[] = []
  const server = createServer((socket) => {
    sockets.push(socket)
    socket.on('error', () => undefined)
    if (greeting) socket.once('data', () => socket.write(greeting))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const database = createDatabase(`postgresql://nobody:nothing@127.0.0.1:${String(port)}/none`)
  try {
    expect(await Promise.all([database.isUp(), database.isUp()])).toEqual([false, false])
    expect(sockets).toHaveLength(1)
  } finally {
    for (const socket of sockets) socket.destroy()
    server.close()
    await database.close()
  }
})

test('P1-01 the answer follows the database down and up again', async () => {
  const real = new URL(process.env.API_DATABASE_URL ?? '')
  const sockets: Socket[] = []
  let reachable = false
  // Stands between the client and the real Postgres, so the test can cut the line.
  const proxy = createServer((socket) => {
    sockets.push(socket)
    socket.on('error', () => undefined)
    if (!reachable) return socket.destroy()
    const upstream = connect(Number(real.port), real.hostname)
    upstream.on('error', () => undefined)
    socket.on('close', () => upstream.destroy())
    return socket.pipe(upstream).pipe(socket)
  }).listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  const through = new URL(real)
  through.hostname = '127.0.0.1'
  through.port = String((proxy.address() as AddressInfo).port)
  const database = createDatabase(through.href)
  try {
    expect(await database.isUp()).toBe(false)
    reachable = true
    expect(await database.isUp()).toBe(true)
    reachable = false
    for (const socket of sockets) socket.destroy()
    expect(await database.isUp()).toBe(false)
  } finally {
    await database.close()
    proxy.close()
  }
})
