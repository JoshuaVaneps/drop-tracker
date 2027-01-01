import { describe, expect, test } from 'vitest'
import { loadApiConfig, loadWorkerConfig } from './index.js'

const good = { API_PORT: '8080', API_DATABASE_URL: 'postgresql://user:sample-password@127.0.0.1:5432/db' }

describe('SEC-1 settings', () => {
  test('are read, typed and given a local-only host by default', () => {
    expect(loadApiConfig(good)).toEqual({ ...good, API_PORT: 8080, HOST: '127.0.0.1' })
  })

  test('that are wrong stop the service, naming the setting and not its value', () => {
    const load = () =>
      loadApiConfig({ API_PORT: '99999', API_DATABASE_URL: 'mysql://user:sample-password@db/x' })
    expect(load).toThrow(/API_PORT, API_DATABASE_URL/)
    expect(load).not.toThrow(/sample-password/)
  })

  test('name everything that is missing at once', () => {
    expect(() => loadWorkerConfig({})).toThrow(/WORKER_PORT, WORKER_DATABASE_URL, QUEUE_REDIS_URL/)
  })
})
