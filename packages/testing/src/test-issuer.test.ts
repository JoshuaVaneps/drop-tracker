import { createLocalJWKSet, jwtVerify } from 'jose'
import type { JSONWebKeySet } from 'jose'
import { expect, test } from 'vitest'
import { createTestIssuer } from './index.js'

const keySet = async (issuer: Awaited<ReturnType<typeof createTestIssuer>>) =>
  createLocalJWKSet(JSON.parse(new TextDecoder().decode(await issuer.keys.fetch('x'))) as JSONWebKeySet)

test('S03 the test issuer signs tokens that its own public keys verify, and no others', async () => {
  const [one, two] = await Promise.all([createTestIssuer(), createTestIssuer()])
  const token = await one.sign({ sub: 'ada' })
  const { payload } = await jwtVerify(token, await keySet(one))
  expect(payload).toMatchObject({ sub: 'ada', token_use: 'access', client_id: one.clientId })
  await expect(jwtVerify(token, await keySet(two))).rejects.toThrow()
})

test('S03 the test issuer never publishes its private key', async () => {
  const issuer = await createTestIssuer()
  const text = new TextDecoder().decode(await issuer.keys.fetch('x'))
  const published = JSON.parse(text) as { keys: object[] }
  expect(Object.keys(published.keys[0] ?? {}).sort()).toEqual(['alg', 'e', 'kid', 'kty', 'n', 'use'])
})
