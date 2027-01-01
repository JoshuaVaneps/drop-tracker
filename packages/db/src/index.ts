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
  return {
    async isUp() {
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<false>((resolve) => {
        timer = setTimeout(resolve, HEALTH_LIMIT_MS, false)
      })
      const answer = prisma.$queryRaw`select 1`.then(
        () => true,
        () => false,
      )
      const up = await Promise.race([answer, late])
      clearTimeout(timer)
      return up
    },
    close,
  }
}
