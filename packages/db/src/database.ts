import { createClient } from './client.js'
import type { PrismaClient } from './generated/client.js'

/** The client behind a Database. Not exported from the package, so only packages/db can reach it (ARCH-5). */
export const client = Symbol('client')

export interface Database {
  readonly [client]: PrismaClient
  /** True when a query succeeds. Never throws: a health check must be able to say "down". */
  isUp(): Promise<boolean>
  close(): Promise<void>
}

const HEALTH_LIMIT_MS = 2_000

export function createDatabase(
  connectionString: string,
  options: { maxConnections?: number } = {},
): Database {
  const { prisma, close } = createClient(connectionString, options.maxConnections)
  // Shared while it runs. A query that hangs keeps its connection until query_timeout, and a new one for each health
  // request would soon hold the whole pool.
  let probe: Promise<boolean> | undefined
  return {
    [client]: prisma,
    async isUp() {
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<false>((resolve) => {
        timer = setTimeout(resolve, HEALTH_LIMIT_MS, false)
      })
      probe ??= prisma.$queryRaw`select 1`
        .then(
          () => true,
          () => false,
        )
        .finally(() => {
          probe = undefined
        })
      const up = await Promise.race([probe, late])
      clearTimeout(timer)
      return up
    },
    close,
  }
}
