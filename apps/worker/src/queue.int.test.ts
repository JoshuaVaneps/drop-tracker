import { Redis } from 'ioredis'
import { expect, test } from 'vitest'
import { loadWorkerConfig } from '@drop-tracker/config'
import { connectQueue } from './queue.js'

test('P1-01 the worker reaches Valkey, which never evicts queue keys', async () => {
  const url = loadWorkerConfig(process.env).QUEUE_REDIS_URL
  const queue = connectQueue(url)
  expect(await queue.isUp()).toBe(true)
  queue.close()
  const redis = new Redis(url)
  expect(await redis.config('GET', 'maxmemory-policy')).toEqual(['maxmemory-policy', 'noeviction'])
  redis.disconnect()
})

test('P1-01 a queue that is not there is reported as down', async () => {
  const queue = connectQueue('redis://127.0.0.1:1')
  expect(await queue.isUp()).toBe(false)
  queue.close()
})
