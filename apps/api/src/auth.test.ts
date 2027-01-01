import { createHmac } from 'node:crypto'
import request from 'supertest'
import { beforeAll, describe, expect, test } from 'vitest'
import { createTestIssuer } from '@drop-tracker/testing'
import type { TestIssuer } from '@drop-tracker/testing'
import type { Actor } from '@drop-tracker/db'
import { createApp } from './app.js'
import { createTokenVerifier } from './tokens.js'

const ID = '7f1f3f0e-5b1c-4a6e-9d53-0a6d2f6f1c11'
let issuer: TestIssuer
let stranger: TestIssuer
let actors: Actor[]

const appFor = (trusted: TestIssuer) =>
  createApp({
    database: { isUp: () => Promise.resolve(true) },
    verifyToken: createTokenVerifier({ issuer: trusted.issuer, clientIds: [trusted.clientId] }, trusted.keys),
    ownProfile: (actor) => {
      actors.push(actor)
      return Promise.resolve({ id: ID, timezone: 'America/New_York' })
    },
  })
const me = (token?: string, trusted = issuer) => {
  const call = request(appFor(trusted)).get('/api/v1/me')
  return token === undefined ? call : call.set('authorization', `Bearer ${token}`)
}

beforeAll(async () => {
  // The stranger uses the same names and key id, so only the signature can tell them apart.
  ;[issuer, stranger] = await Promise.all([createTestIssuer(), createTestIssuer()])
  actors = []
})

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const decode = (part = '') => JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<string, unknown>
/** Rewrites a good token's contents and keeps its signature. */
const altered = async (claims: object) => {
  const [header, payload, signature] = (await issuer.sign()).split('.')
  return [header, encode({ ...decode(payload), ...claims }), signature].join('.')
}

describe('BE-01 a token that is not good enough gives 401', () => {
  test.each<[string, () => Promise<string> | string]>([
    ['expired', () => issuer.sign({}, { expiresIn: -1 })],
    ['not valid yet', () => issuer.sign({ nbf: Math.floor(Date.now() / 1000) + 600 })],
    ['altered to name someone else', () => altered({ sub: 'ben' })],
    ['altered to gain a role', () => altered({ 'cognito:groups': ['OPERATOR'] })],
    ['signed by someone else', () => stranger.sign()],
    ['from another issuer', () => issuer.sign({ iss: 'https://issuer.example/other-pool' })],
    ['for another app', () => issuer.sign({ client_id: 'another-app' })],
    ['for no app', () => issuer.sign({ client_id: undefined })],
    ['an ID token', () => issuer.sign({ token_use: 'id', aud: issuer.clientId, client_id: undefined })],
    ['an ID token that also names the client', () => issuer.sign({ token_use: 'id' })],
    ['without a kind', () => issuer.sign({ token_use: undefined })],
    ['without a subject', () => issuer.sign({ sub: undefined })],
    ['with an empty subject', () => issuer.sign({ sub: '' })],
    ['without an expiry', () => issuer.sign({ exp: undefined })],
    ['signed with a key the issuer does not have', () => issuer.sign({}, { kid: 'unknown-key' })],
    ['not a token', () => 'not.a.token'],
    [
      'unsigned, and saying so',
      async () =>
        `${encode({ alg: 'none', kid: 'test-key-1' })}.${(await issuer.sign()).split('.')[1] ?? ''}.x`,
    ],
    [
      'signed with the public key as if it were a password',
      async () => {
        const body = `${encode({ alg: 'HS256', kid: 'test-key-1' })}.${(await issuer.sign()).split('.')[1] ?? ''}`
        const published = Buffer.from(await issuer.keys.fetch('x'))
        return `${body}.${createHmac('sha256', published).update(body).digest('base64url')}`
      },
    ],
  ])('%s', async (_, make) => {
    const before = actors.length
    const res = await me(await make())
    expect([res.status, res.body]).toEqual([401, { error: 'unauthenticated' }])
    expect(res.headers['www-authenticate']).toBe('Bearer')
    expect(actors).toHaveLength(before) // the database was never asked
  })

  test('no token, or one sent another way', async () => {
    const token = await issuer.sign()
    expect((await me()).status).toBe(401)
    const app = request(appFor(issuer))
    expect((await app.get('/api/v1/me').set('authorization', token)).status).toBe(401)
    expect((await app.get(`/api/v1/me?access_token=${token}`)).status).toBe(401)
    expect((await app.get('/api/v1/me').set('cookie', `token=${token}`)).status).toBe(401)
  })
})

describe('BE-01 a good token', () => {
  test.each([
    ['no group', undefined],
    ['an empty list', []],
    ['a group this app does not know', ['ADMIN']],
    ['a group that only looks right', ['user', 'USERS']],
  ])('without a role gives 403: %s', async (_, groups) => {
    const res = await me(await issuer.sign({ 'cognito:groups': groups }))
    expect([res.status, res.body]).toEqual([403, { error: 'forbidden' }])
  })

  test.each([[['USER']], [['OPERATOR']], [['OPERATOR', 'USER', 'ADMIN']]])(
    'with %j says who is calling, and is never cached',
    async (groups) => {
      const res = await me(await issuer.sign({ sub: 'ada', 'cognito:groups': groups }))
      const roles = ['USER', 'OPERATOR'].filter((r) => groups.includes(r))
      expect([res.status, res.body]).toEqual([200, { id: ID, timezone: 'America/New_York', roles }])
      expect(res.headers['cache-control']).toBe('no-store')
      expect(actors.at(-1)).toEqual({ issuer: issuer.issuer, subject: 'ada', roles })
    },
  )

  test('gives 503, not 401, when the issuer cannot be reached, and works once it can', async () => {
    const other = await createTestIssuer()
    const app = request(appFor(other))
    const auth = `Bearer ${await other.sign()}`
    other.keys.down = true
    const res = await app.get('/api/v1/me').set('authorization', auth)
    expect([res.status, res.body]).toEqual([503, { error: 'sign_in_unavailable' }])
    other.keys.down = false
    expect((await app.get('/api/v1/me').set('authorization', auth)).status).toBe(200)
  })

  test.each(['not json', '{}', '{"keys":[{"kid":"test-key-1"}]}'])(
    'gives 503 when the issuer answers with keys nobody can use: %s',
    async (answer) => {
      const other = await createTestIssuer()
      other.keys.fetch = () => Promise.resolve(new TextEncoder().encode(answer).buffer)
      expect((await me(await other.sign(), other)).status).toBe(503)
    },
  )

  test('works after the issuer changes its key', async () => {
    const other = await createTestIssuer()
    const app = request(appFor(other))
    const status = async () =>
      (await app.get('/api/v1/me').set('authorization', `Bearer ${await other.sign()}`)).status
    expect(await status()).toBe(200)
    await other.rotate('test-key-2')
    expect(await status()).toBe(200)
  })

  test('is not called bad while the library waits to fetch keys again', async () => {
    const other = await createTestIssuer()
    const app = request(appFor(other))
    const status = async (token: string) =>
      (await app.get('/api/v1/me').set('authorization', `Bearer ${token}`)).status
    // A stranger's made-up key id starts the wait. Then the real key changes.
    expect(await status(await other.sign({}, { kid: 'made-up' }))).toBe(401)
    await other.rotate('test-key-2')
    expect(await status(await other.sign())).toBe(503)
  })

  test("needs the issuer's keys only once, from the issuer's own address", async () => {
    const other = await createTestIssuer()
    const app = request(appFor(other))
    for (let n = 0; n < 3; n++) {
      const res = await app.get('/api/v1/me').set('authorization', `Bearer ${await other.sign()}`)
      expect(res.status).toBe(200)
    }
    expect(other.keys.requests).toEqual([`${other.issuer}/.well-known/jwks.json`])
  })
})

test('BE-01 a token that names another issuer never reaches the library, which would remember each name for ever', async () => {
  const other = await createTestIssuer()
  const app = request(appFor(other))
  for (const iss of ['https://evil.example/1', `${other.issuer}/`, undefined, [other.issuer]]) {
    const token = await other.sign({ iss })
    expect((await app.get('/api/v1/me').set('authorization', `Bearer ${token}`)).status).toBe(401)
  }
  expect(other.keys.requests).toEqual([])
})
