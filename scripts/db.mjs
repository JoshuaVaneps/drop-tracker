// Database jobs for the local Postgres. Cloud migrations run as their own job (P12), never from here.
//   migrate      apply the committed migrations
//   new <name>   write a migration from the schema, for review, without applying it
//   seed         add invented data
//   test [...]   make the test database again, migrate it, and run the integration tests
import { spawnSync } from 'node:child_process'
import { localEnv, root } from './ports.mjs'

const [job, ...rest] = process.argv.slice(2)
const env = { ...process.env, ...localEnv() }
if (job === 'test') {
  for (const name of Object.keys(env).filter((n) => n.endsWith('DATABASE_URL'))) {
    env[name] = env[name].replace(/\/drop_tracker$/, '/drop_tracker_test')
  }
}
const run = (command) => {
  const { status } = spawnSync(command, { cwd: root, shell: true, stdio: 'inherit', env })
  if (status !== 0) process.exit(status ?? 1)
}
const db = 'pnpm --filter @drop-tracker/db exec'
const url = env.MIGRATION_DATABASE_URL

const migrate = () => {
  run(`${db} prisma migrate deploy`)
  run(`node packages/db/scripts/local-logins.mjs ${url}`)
}

switch (job) {
  case 'migrate':
    migrate()
    break
  case 'new':
    if (!/^[a-z0-9_]+$/.test(rest[0] ?? '')) {
      console.error('Name it in lower case with underscores: pnpm db:new add_something')
      process.exit(1)
    }
    run(`${db} prisma migrate dev --create-only --name ${rest[0]}`)
    break
  case 'seed':
    run(`pnpm exec tsx --conditions=@drop-tracker/source packages/db/scripts/seed.ts ${url}`)
    break
  case 'test':
    run(`node packages/db/scripts/recreate.mjs ${url}`)
    migrate()
    run(`pnpm exec vitest run --project integration ${rest.join(' ')}`)
    break
  default:
    console.error('Use: migrate, new <name>, seed or test')
    process.exit(1)
}
