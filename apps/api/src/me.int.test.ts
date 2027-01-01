import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, expect, test } from 'vitest'
import { loadApiConfig } from '@drop-tracker/config'
import { createDatabase, getOwnProfile, withActor } from '@drop-tracker/db'
import { meSchema } from '@drop-tracker/domain'
import { createTestIssuer } from '@drop-tracker/testing'
import { createApp } from './app.js'
import { createTokenVerifier } from './tokens.js'

const database = createDatabase(loadApiConfig(process.env).API_DATABASE_URL)
const issuer = await createTestIssuer()
const app = request(
  createApp({
    database,
    verifyToken: createTokenVerifier({ issuer: issuer.issuer, clientIds: [issuer.clientId] }, issuer.keys),
    ownProfile: (actor) => withActor(database, actor, getOwnProfile),
  }),
)
afterAll(() => database.close())

test('BE-01 the person in the database is the one in the token, whatever the request says', async () => {
  const [ada, ben] = [`ada-${randomUUID()}`, `ben-${randomUUID()}`]
  const me = async (sub: string, path = '/api/v1/me', headers = {}) => {
    const token = await issuer.sign({ sub })
    const res = await app.get(path).set({ ...headers, authorization: `Bearer ${token}` })
    expect(res.status).toBe(200)
    return meSchema.parse(res.body).id
  }
  const adaId = await me(ada)
  const benId = await me(ben)
  expect(benId).not.toBe(adaId)
  expect(await me(ada)).toBe(adaId)
  // None of these is a way to become Ben.
  expect(await me(ada, `/api/v1/me?userId=${benId}&sub=${ben}`)).toBe(adaId)
  expect(await me(ada, '/api/v1/me', { 'x-user-id': benId, 'x-forwarded-user': ben })).toBe(adaId)
})
