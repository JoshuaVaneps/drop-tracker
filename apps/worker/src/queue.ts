import { Redis } from 'ioredis'

export interface QueueConnection {
  isUp(): Promise<boolean>
  close(): void
}

/** P1 only proves the connection. BullMQ and the queues arrive with P4. */
export function connectQueue(url: string): QueueConnection {
  const redis = new Redis(url, { maxRetriesPerRequest: 1, connectTimeout: 2_000, commandTimeout: 2_000 })
  // ioredis reconnects by itself; without a listener each attempt would print a stack trace.
  redis.on('error', () => undefined)
  return {
    async isUp() {
      try {
        await redis.ping()
        return true
      } catch {
        return false
      }
    },
    close: () => {
      redis.disconnect()
    },
  }
}
