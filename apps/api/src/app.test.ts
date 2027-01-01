import request from 'supertest'
import { describe, expect, test } from 'vitest'
import { createApp } from './app.js'

const unused = {
  verifyToken: () => Promise.reject(new Error('not used here')),
  ownProfile: () => Promise.reject(new Error('not used here')),
}
const withDatabase = (isUp: () => Promise<boolean>) => request(createApp({ database: { isUp }, ...unused }))
const up = () => Promise.resolve(true)
const down = () => Promise.resolve(false)

describe('BE-01 the API', () => {
  test('is alive even when the database is down, and says it is not ready', async () => {
    const api = withDatabase(down)
    expect((await api.get('/healthz')).status).toBe(200)
    expect((await api.get('/readyz')).status).toBe(503)
  })

  test.each([
    ['up', up],
    ['down', down],
  ])('reports a database that is %s and forbids caching the answer', async (state, isUp) => {
    const res = await withDatabase(isUp).get('/api/v1/status')
    expect(res.body).toEqual({ service: 'api', database: state })
    expect(res.headers['cache-control']).toBe('no-store')
  })

  test('answers an unknown path with 404 in JSON', async () => {
    const res = await withDatabase(up).get('/nowhere')
    expect([res.status, res.body]).toEqual([404, { error: 'not_found' }])
  })

  test('hides the reason for an unexpected failure', async () => {
    const res = await withDatabase(() => Promise.reject(new Error('password=hunter2'))).get('/readyz')
    expect([res.status, res.text]).toEqual([500, '{"error":"internal_error"}'])
  })
})
