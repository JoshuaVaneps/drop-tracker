import { createClient } from './client.js'

export interface Database {
  /** True when a query succeeds. Never throws: a health check must be able to say "down". */
  isUp(): Promise<boolean>
  close(): Promise<void>
}

const HEALTH_LIMIT_MS = 2_000

/** withActor(), which every query about a user goes through, arrives with P2-02. */
export function createDatabase(connectionString: string): Database {
  const { prisma, close } = createClient(connectionString)
  // Shared while it runs. A query that hangs keeps its connection until query_timeout, and a new one for each health
  // request would soon hold the whole pool.
  let probe: Promise<boolean> | undefined
  return {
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
