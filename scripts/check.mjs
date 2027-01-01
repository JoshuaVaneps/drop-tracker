// The one check script, for people, agents, the pre-push hook and CI.
//   node scripts/check.mjs            fast checks, run side by side
//   node scripts/check.mjs --all      everything CI runs; needs pnpm services:up
//   node scripts/check.mjs --only lint,unit
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FAST = {
  rules: 'node method/check.mjs',
  method: 'pnpm test:method',
  format: 'pnpm format:check',
  types: 'pnpm typecheck',
  lint: 'pnpm lint',
  unit: 'pnpm test',
}
// Each stage waits for the one before it; tasks inside a stage run together.
const SLOW = [{ integration: 'pnpm test:integration', build: 'pnpm build' }, { e2e: 'pnpm test:e2e' }]

function run(name, command) {
  const started = Date.now()
  return new Promise((resolve) => {
    const child = spawn(command, { cwd: root, shell: true, env: { ...process.env, FORCE_COLOR: '0' } })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('close', (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1)
      const warned = name === 'rules' && out.includes('WARN ')
      console.log(`${code === 0 ? 'pass' : 'FAIL'}  ${name.padEnd(12)} ${seconds}s`)
      if (code !== 0 || warned) console.log(`\n${out.trim()}\n`)
      resolve(code === 0)
    })
  })
}
const stage = async (tasks) =>
  (await Promise.all(Object.entries(tasks).map(([n, c]) => run(n, c)))).every(Boolean)

const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null
const every = Object.assign({}, FAST, ...SLOW)
const unknown = only?.filter((n) => !every[n]) ?? []
if (unknown.length) {
  console.error(`No check is called ${unknown.join(', ')}. Choose from ${Object.keys(every).join(', ')}.`)
  process.exit(2)
}
let ok = true
for (const tasks of only
  ? [Object.fromEntries(only.map((n) => [n, every[n]]))]
  : args.includes('--all')
    ? [FAST, ...SLOW]
    : [FAST]) {
  ok = await stage(tasks)
  if (!ok) break
}
console.log(
  ok
    ? '\nAll checks passed.'
    : '\nSome checks failed. Each rule failure names its fix; the rest show their own output.',
)
process.exit(ok ? 0 : 1)
