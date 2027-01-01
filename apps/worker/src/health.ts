import { createServer } from 'node:http'
import type { Server } from 'node:http'

export type Probe = () => Promise<boolean>

/** /healthz says the process runs. /readyz says every dependency answers. Neither says which one failed. */
export function createHealthServer(probes: readonly Probe[]): Server {
  const ready = async () => {
    const results = await Promise.all(probes.map((probe) => probe().catch(() => false)))
    return results.every(Boolean)
  }
  return createServer((req, res) => {
    const send = (code: number, status: string) => {
      res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify({ status }))
    }
    if (req.url === '/healthz') send(200, 'ok')
    else if (req.url === '/readyz') {
      void ready().then((ok) => {
        send(ok ? 200 : 503, ok ? 'ready' : 'not_ready')
      })
    } else send(404, 'not_found')
  })
}
