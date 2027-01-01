// Starts everything for local work. Needs pnpm services:up. Ctrl+C stops all of it.
import { spawn, spawnSync } from 'node:child_process'
import { localEnv, root } from './ports.mjs'

const env = { ...process.env, ...localEnv() }
const first = spawnSync('pnpm exec tsc -b', { cwd: root, shell: true, stdio: 'inherit' })
if (first.status !== 0) process.exit(first.status ?? 1)
const migrated = spawnSync('node scripts/db.mjs migrate', { cwd: root, shell: true, stdio: 'inherit' })
if (migrated.status !== 0) process.exit(migrated.status ?? 1)

const watch = 'pnpm exec tsx watch --conditions=@drop-tracker/source'
const commands = {
  types: 'pnpm exec tsc -b --watch --preserveWatchOutput',
  api: `${watch} apps/api/src/main.ts`,
  worker: `${watch} apps/worker/src/main.ts`,
  web: 'pnpm --filter @drop-tracker/web dev',
  spa: 'pnpm --filter @drop-tracker/spa dev',
}
for (const [name, command] of Object.entries(commands)) {
  const child = spawn(command, { cwd: root, shell: true, env })
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (data) => {
      for (const line of String(data)
        .split('\n')
        .filter((l) => l.trim()))
        console.log(`[${name}] ${line}`)
    })
  }
  child.on('exit', (code) => console.log(`[${name}] stopped (${code})`))
}
console.log(
  `Web  http://127.0.0.1:${env.WEB_PORT}\nSPA  http://127.0.0.1:${env.SPA_PORT}\nAPI  http://127.0.0.1:${env.API_PORT}/readyz`,
)
