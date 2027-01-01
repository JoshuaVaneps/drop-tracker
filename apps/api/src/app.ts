import express from 'express'
import type { ErrorRequestHandler, Express } from 'express'
import type { Database } from '@drop-tracker/db'
import type { Status } from '@drop-tracker/domain'

export interface Dependencies {
  database: Pick<Database, 'isUp'>
}

const onError: ErrorRequestHandler = (_error, _req, res, next) => {
  if (res.headersSent) {
    next(_error)
    return
  }
  // The caller learns that it failed, never why: details belong in the log.
  res.status(500).json({ error: 'internal_error' })
}

/** Builds the API without starting it, so a test can hand it fakes. */
export function createApp({ database }: Dependencies): Express {
  const app = express()
  app.disable('x-powered-by')

  // Alive: the process answers. It stays green when Postgres is down, so an outage does not cause restarts.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' })
  })
  // Ready: it can do useful work.
  app.get('/readyz', async (_req, res) => {
    const up = await database.isUp()
    res.status(up ? 200 : 503).json({ status: up ? 'ready' : 'not_ready' })
  })
  app.get('/api/v1/status', async (_req, res) => {
    const body: Status = { service: 'api', database: (await database.isUp()) ? 'up' : 'down' }
    res.set('cache-control', 'no-store').json(body)
  })

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })
  app.use(onError)
  return app
}
