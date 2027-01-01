import { describe, expect, test } from 'vitest'
import { loadApiConfig, loadWorkerConfig } from './index.js'

const good = {
  API_PORT: '8080',
  API_DATABASE_URL: 'postgresql://user:sample-password@127.0.0.1:5432/db',
  AUTH_ISSUER: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_Example',
  AUTH_CLIENT_IDS: 'web, cli',
}

describe('SEC-1 settings', () => {
  test('are read, typed and given a local-only host by default', () => {
    expect(loadApiConfig(good)).toEqual({
      ...good,
      API_PORT: 8080,
      HOST: '127.0.0.1',
      AUTH_CLIENT_IDS: ['web', 'cli'],
      AUTH_ALLOW_TEST_ISSUER: false,
    })
  })

  test('that are wrong stop the service, naming the setting and not its value', () => {
    const load = () =>
      loadApiConfig({ ...good, API_PORT: '99999', API_DATABASE_URL: 'mysql://user:sample-password@db/x' })
    expect(load).toThrow(/API_PORT, API_DATABASE_URL/)
    expect(load).not.toThrow(/sample-password/)
  })

  test('name everything that is missing at once', () => {
    expect(() => loadWorkerConfig({})).toThrow(/WORKER_PORT, WORKER_DATABASE_URL, QUEUE_REDIS_URL/)
  })
})

describe('S03 the test issuer', () => {
  const AUTH_ISSUER = 'https://issuer.example/test-pool'
  const allowed = { ...good, AUTH_ISSUER, AUTH_ALLOW_TEST_ISSUER: 'true' }

  test('is accepted only when it is allowed by name', () => {
    expect(loadApiConfig(allowed).AUTH_ISSUER).toBe(AUTH_ISSUER)
    expect(() => loadApiConfig({ ...good, AUTH_ISSUER })).toThrow(/AUTH_ISSUER/)
  })

  test('stops the API from starting in production, allowed or not', () => {
    expect(() => loadApiConfig({ ...allowed, NODE_ENV: 'production' })).toThrow(/AUTH_ISSUER/)
    expect(() => loadApiConfig({ ...good, NODE_ENV: 'production' })).not.toThrow()
  })

  test('is refused when other machines can reach the API, whatever NODE_ENV says', () => {
    for (const HOST of ['0.0.0.0', '::', '10.0.0.5', 'api.internal']) {
      expect(() => loadApiConfig({ ...allowed, HOST })).toThrow(/AUTH_ISSUER/)
      expect(() => loadApiConfig({ ...good, HOST })).not.toThrow()
    }
  })

  test.each([
    'http://cognito-idp.us-east-1.amazonaws.com/us-east-1_Example',
    'https://cognito-idp.us-east-1.amazonaws.com.evil.example/us-east-1_Example',
    'https://evil.example/cognito-idp.us-east-1.amazonaws.com/us-east-1_Example',
    'https://cognito-idp.us-east-1.amazonaws.com/',
  ])('cannot pass as Cognito: %s', (lookalike) => {
    expect(() => loadApiConfig({ ...good, AUTH_ISSUER: lookalike })).toThrow(/AUTH_ISSUER/)
  })
})
