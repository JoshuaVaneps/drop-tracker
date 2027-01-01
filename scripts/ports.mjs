// Every folder gets its own ports, so worktrees run side by side. The main checkout is slot 0.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = 21_000
const NAMES = [
  'WEB_PORT',
  'SPA_PORT',
  'API_PORT',
  'WORKER_PORT',
  'RETAILER_PORT',
  'POSTGRES_PORT',
  'VALKEY_PORT',
  'STORYBOOK_PORT',
]

export function slotFor(folder, isMainCheckout) {
  if (isMainCheckout) return 0
  return (createHash('sha256').update(folder.toLowerCase()).digest().readUInt16BE(0) % 399) + 1
}

export function portsFor(slot) {
  return Object.fromEntries(NAMES.map((name, i) => [name, BASE + slot * 10 + i]))
}

function isMainCheckout() {
  try {
    const git = (arg) =>
      path.resolve(root, execFileSync('git', ['rev-parse', arg], { cwd: root, encoding: 'utf8' }).trim())
    return git('--git-dir') === git('--git-common-dir')
  } catch {
    return true
  }
}

/** Ports, and the local addresses built from them. The password is for a database only this machine can reach. */
export function localEnv() {
  const slot = slotFor(root, isMainCheckout())
  const p = portsFor(slot)
  const database = (role) => `postgresql://${role}:local-only@127.0.0.1:${p.POSTGRES_PORT}/drop_tracker`
  return Object.fromEntries(
    Object.entries({
      ...p,
      COMPOSE_PROJECT_NAME: slot === 0 ? 'drop-tracker' : `drop-tracker-${slot}`,
      // One address per database role, as in the cloud. The owner's is for migrations only.
      API_DATABASE_URL: database('drop_tracker_api'),
      WORKER_DATABASE_URL: database('drop_tracker_worker'),
      MIGRATION_DATABASE_URL: database('drop_tracker'),
      QUEUE_REDIS_URL: `redis://127.0.0.1:${p.VALKEY_PORT}`,
      // Nothing answers at this address: there is no sign-in to use until P7. Tests make their own issuer.
      AUTH_ISSUER: 'https://issuer.example/local',
      AUTH_CLIENT_IDS: 'local-web',
      AUTH_ALLOW_TEST_ISSUER: 'true',
      INTERNAL_API_URL: `http://127.0.0.1:${p.API_PORT}`,
    }).map(([k, v]) => [k, String(v)]),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, value] of Object.entries(localEnv())) console.log(`${name}=${value}`)
}
