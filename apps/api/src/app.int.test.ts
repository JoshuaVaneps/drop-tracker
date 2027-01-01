import request from 'supertest'
import { expect, test } from 'vitest'
import { loadApiConfig } from '@drop-tracker/config'
import { createDatabase } from '@drop-tracker/db'
import { statusSchema } from '@drop-tracker/domain'
import { createApp } from './app.js'

test('P1-01 the API reports a real Postgres as up, in the shared contract', async () => {
  const database = createDatabase(loadApiConfig(process.env).API_DATABASE_URL)
  const res = await request(
    createApp({
      database,
      verifyToken: () => Promise.reject(new Error('not used here')),
      ownProfile: () => Promise.reject(new Error('not used here')),
    }),
  ).get('/api/v1/status')
  expect(statusSchema.parse(res.body).database).toBe('up')
  await database.close()
})
