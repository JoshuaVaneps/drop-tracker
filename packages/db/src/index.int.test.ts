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
