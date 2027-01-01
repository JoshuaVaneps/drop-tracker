import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import { PrismaClient } from './generated/client.js'

/** Only packages/db holds a client (ARCH-5). Others get the functions in index.ts. */
export function createClient(
  connectionString: string,
  maxConnections = 5,
): { prisma: PrismaClient; close: () => Promise<void> } {
  const pool = new pg.Pool({
    connectionString,
    max: maxConnections,
    connectionTimeoutMillis: 2_000,
    query_timeout: 10_000,
  })
  // Without a listener, an idle connection dropped by the server would end the process.
  pool.on('error', () => undefined)
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
  return {
    prisma,
    async close() {
      await prisma.$disconnect()
      await pool.end()
    },
  }
}
