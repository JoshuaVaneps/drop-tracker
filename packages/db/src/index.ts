import pg from 'pg'

export interface Database {
  /** True when a query succeeds. Never throws: a health check must be able to say "down". */
  isUp(): Promise<boolean>
  close(): Promise<void>
}

/** P1 only proves the connection. The schema, Prisma and withActor() arrive with P2. */
export function createDatabase(connectionString: string): Database {
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 2_000, query_timeout: 2_000 })
  // Without a listener, an idle connection dropped by the server would end the process.
  pool.on('error', () => undefined)
  return {
    async isUp() {
      try {
        await pool.query('select 1')
        return true
      } catch {
        return false
      }
    },
    close: () => pool.end(),
  }
}
