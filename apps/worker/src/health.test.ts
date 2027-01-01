import type { AddressInfo } from 'node:net'
import { expect, test } from 'vitest'
import { createHealthServer } from './health.js'
import type { Probe } from './health.js'

const up: Probe = () => Promise.resolve(true)
const down: Probe = () => Promise.resolve(false)
const broken: Probe = () => Promise.reject(new Error('refused'))

async function statuses(probes: Probe[]) {
  const server = createHealthServer(probes)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const found = await Promise.all(['/healthz', '/readyz'].map(async (p) => (await fetch(base + p)).status))
  server.close()
  return found
}

test.each([
  ['everything answers', [up, up], 200],
  ['one dependency is down', [up, down], 503],
  ['one dependency throws', [broken, up], 503],
])('P1-01 the worker stays alive and reports readiness when %s', async (_, probes, ready) => {
  expect(await statuses(probes)).toEqual([200, ready])
})
