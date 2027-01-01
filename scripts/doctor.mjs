// Says what this machine is missing, and why it matters. Changes nothing.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { root } from './ports.mjs'

const out = (command) => {
  const r = spawnSync(command, { shell: true, encoding: 'utf8', cwd: root, timeout: 20_000 })
  return r.status === 0 ? r.stdout.trim() : null
}
const atLeast = (have, want) => {
  const [a, b] = [have, want].map((v) => (v.match(/\d+/g) ?? []).map(Number))
  for (let i = 0; i < b.length; i++) if ((a[i] ?? 0) !== b[i]) return (a[i] ?? 0) > b[i]
  return true
}
const node = fs.readFileSync(path.join(root, '.node-version'), 'utf8').trim()
const rows = []
const add = (level, name, detail) => rows.push([level, name, detail])

add(
  process.versions.node === node ? 'ok' : 'note',
  'Node',
  `${process.versions.node}; pnpm scripts use ${node}`,
)
const pnpm = out('pnpm --version')
add(pnpm ? 'ok' : 'MISSING', 'pnpm', pnpm ?? 'run: corepack enable pnpm')
const docker = out('docker info --format {{.ServerVersion}}')
add(
  docker ? 'ok' : 'MISSING',
  'Docker',
  docker ?? 'start Docker Desktop; the database and the full checks need it',
)
add(
  fs.existsSync(path.join(root, 'node_modules')) ? 'ok' : 'MISSING',
  'Packages',
  fs.existsSync(path.join(root, 'node_modules')) ? 'installed' : 'run: pnpm install',
)
const hooks = out('git config core.hooksPath')
add(hooks === '.githooks' ? 'ok' : 'MISSING', 'Git hooks', hooks === '.githooks' ? 'on' : 'run: pnpm install')
const email = out('git config user.email') ?? ''
const signing = out('git config --type=bool commit.gpgsign') === 'true'
add(
  !email.endsWith('@users.noreply.github.com') ? 'MISSING' : signing ? 'note' : 'ok',
  'Commit email',
  !email.endsWith('@users.noreply.github.com')
    ? 'commits here are public. Run: git config user.email <your GitHub noreply address>'
    : signing
      ? 'commits are signed, which publishes that key. To stop: git config commit.gpgsign false'
      : 'GitHub noreply address',
)
const leaks = out('gitleaks version')
add(leaks ? 'ok' : 'note', 'gitleaks', leaks ?? 'optional here, CI runs it: winget install Gitleaks.Gitleaks')
add(
  out('gh auth status') !== null ? 'ok' : 'note',
  'GitHub CLI',
  out('gh auth status') !== null ? 'signed in' : 'needed to open pull requests: gh auth login',
)
const claude = out('claude --version')?.match(/[\d.]+/)?.[0]
if (claude)
  add(
    atLeast(claude, '2.1.295') ? 'ok' : 'note',
    'Claude Code',
    atLeast(claude, '2.1.295')
      ? claude
      : `${claude}; from 2.1.295 a hook that crashes or times out also refuses. Run: claude update`,
  )
const codex = out('codex --version')
add(
  'note',
  'Codex',
  codex ? `${codex}; review and trust this project's hooks, or they do not run` : 'not installed (optional)',
)
for (const tool of ['terraform', 'helm', 'kind'])
  if (!out(`${tool} ${tool === 'kind' ? '--version' : 'version'}`))
    add('later', tool, 'needed from P10 to P12')

for (const [level, name, detail] of rows) console.log(`${level.padEnd(8)} ${name.padEnd(12)} ${detail}`)
process.exit(rows.some(([level]) => level === 'MISSING') ? 1 : 0)
