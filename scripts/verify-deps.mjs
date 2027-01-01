// Proves the dependency set in docs/dependencies.json before anything relies on it (rule DEP-1).
// It builds a small throwaway app per workspace using the exact planned versions, in a temporary
// folder with its own empty package store, and checks:
//   availability, strict peers, runtime, vulnerabilities, clean install twice, production builds and starts.
// Usage: node scripts/verify-deps.mjs [--no-linux] [--keep]
// Writes the result into docs/dependencies.json and docs/dependencies.md.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'docs/dependencies.json')
const plan = JSON.parse(fs.readFileSync(file, 'utf8'))
const flags = new Set(process.argv.slice(2))
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-verify-'))
const app = path.join(work, 'app')
const results = []
const started = Date.now()
let lock = ''

const record = (check, ok, detail) => {
  results.push({ check, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${check}: ${detail}`)
}

function run(command, { cwd = app, env = {}, timeout = 300_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, { cwd, shell: true, env: { ...process.env, CI: 'true', ...env } })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    const timer = setTimeout(() => kill(child), timeout)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, out })
    })
  })
}

function kill(child) {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'])
  else child.kill('SIGTERM')
}

const tail = (text, n = 25) => text.trim().split('\n').slice(-n).join('\n')

// ---------- 1. availability ----------
async function availability() {
  const bad = []
  await Promise.all(
    Object.entries(plan.packages).map(async ([name, { version }]) => {
      for (let attempt = 0; ; attempt++) {
        try {
          const res = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2f')}`, {
            signal: AbortSignal.timeout(30_000),
          })
          const doc = await res.json()
          const found = doc.versions?.[version]
          const age = (Date.now() - Date.parse(doc.time?.[version])) / 86_400_000
          if (!found) bad.push(`${name}@${version} does not exist`)
          else if (found.deprecated) bad.push(`${name}@${version} is deprecated: ${found.deprecated}`)
          else if (age < plan.minimumAgeDays)
            bad.push(`${name}@${version} is only ${age.toFixed(1)} days old`)
          return
        } catch (error) {
          if (attempt === 3) return void bad.push(`${name}: ${error.message}`)
        }
      }
    }),
  )
  const count = Object.keys(plan.packages).length
  record(
    'Availability',
    bad.length === 0,
    bad.join('; ') ||
      `${count} packages exist, none deprecated, all at least ${plan.minimumAgeDays} days old`,
  )
}

// ---------- the throwaway workspace ----------
const deps = (workspace) =>
  Object.fromEntries(
    Object.entries(plan.packages)
      .filter(([, p]) => p.proveIn.includes(workspace))
      .map(([name, p]) => [name, p.version]),
  )
const json = (value) => JSON.stringify(value, null, 2)
const nodeTs = json({
  compilerOptions: {
    target: 'ES2024',
    module: 'NodeNext',
    moduleResolution: 'NodeNext',
    strict: true,
    skipLibCheck: true,
    outDir: 'dist',
    rootDir: 'src',
    types: ['node'],
  },
  include: ['src'],
})

const files = {
  'package.json': json({
    name: 'verify',
    private: true,
    type: 'module',
    packageManager: `pnpm@${plan.pnpm}`,
    dependencies: deps('root'),
  }),
  'pnpm-workspace.yaml': [
    'packages: [spa, web, api, worker]',
    'strictPeerDependencies: true',
    'autoInstallPeers: false',
    'engineStrict: true',
    `nodeVersion: ${plan.node}`,
    `minimumReleaseAge: ${plan.minimumAgeDays * 1440}`,
    'allowBuilds:',
    ...Object.entries(plan.allowBuilds).map(([name, ok]) => `  '${name}': ${ok}`),
    'overrides:',
    ...Object.entries(plan.overrides).map(([name, o]) => `  '${name}': ${o.version}`),
    '',
  ].join('\n'),
  'eslint.config.mjs': `import js from '@eslint/js'
import ts from 'typescript-eslint'
import a11y from 'eslint-plugin-jsx-a11y-x'
import hooks from 'eslint-plugin-react-hooks'
import next from '@next/eslint-plugin-next'
export default ts.config(js.configs.recommended, ts.configs.recommended, {
  files: ['**/*.tsx'],
  plugins: { 'jsx-a11y-x': a11y, 'react-hooks': hooks, '@next/next': next },
  rules: { 'jsx-a11y-x/alt-text': 'error', 'react-hooks/rules-of-hooks': 'error', '@next/next/no-img-element': 'error' },
})
`,
  'unit.test.tsx': `// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { expect, it } from 'vitest'
it('renders', () => { render(<p>hello</p>); expect(screen.getByText('hello')).toBeInTheDocument() })
`,
  'bad.tsx': `export const Bad = () => <img src="x.png" />\n`,
  'vitest.config.ts': `import { defineConfig } from 'vitest/config'
export default defineConfig({ oxc: { jsx: { runtime: 'automatic' } }, test: { include: ['unit.test.tsx'] } })
`,
  'spa/package.json': json({
    name: 'spa',
    private: true,
    type: 'module',
    scripts: { build: 'vite build', storybook: 'storybook build -o story --disable-telemetry' },
    dependencies: deps('spa'),
  }),
  'spa/index.html': `<!doctype html><html lang="en"><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>`,
  'spa/vite.config.ts': `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig({ plugins: [react(), tailwind()] })
`,
  'spa/src/style.css': `@import 'tailwindcss';\n`,
  'spa/src/Button.tsx': `import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { Bell } from 'lucide-react'
export const Button = ({ label }: { label: string }) => <button className={twMerge(clsx('p-2', 'p-4'))}><Bell aria-hidden />{label}</button>
`,
  'spa/src/Button.stories.tsx': `import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './Button'
export default { component: Button } satisfies Meta<typeof Button>
export const Plain: StoryObj<typeof Button> = { args: { label: 'Hi' } }
`,
  'spa/.storybook/main.ts': `import type { StorybookConfig } from '@storybook/react-vite'
export default { stories: ['../src/*.stories.tsx'], addons: ['@storybook/addon-docs', '@storybook/addon-a11y'], framework: '@storybook/react-vite' } satisfies StorybookConfig
`,
  'spa/src/main.tsx': `import './style.css'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { create } from 'zustand'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { onLCP } from 'web-vitals'
import { Button } from './Button'
const useUi = create<{ dense: boolean }>(() => ({ dense: true }))
const schema = z.object({ name: z.string().min(1) })
function Home() {
  const dense = useUi((s) => s.dense)
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })
  return <form onSubmit={form.handleSubmit(() => {})}><input {...form.register('name')} /><Button label={String(dense)} /></form>
}
onLCP(() => {})
const router = createBrowserRouter([{ path: '/', element: <Home /> }])
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
`,
  'web/package.json': json({
    name: 'web',
    private: true,
    scripts: { build: 'next build', start: 'next start -H 127.0.0.1' },
    dependencies: {
      ...deps('web'),
      typescript: plan.packages.typescript.version,
      '@types/node': plan.packages['@types/node'].version,
    },
  }),
  'web/next.config.mjs': `export default { output: 'standalone', turbopack: { root: ${JSON.stringify('..')} } }\n`,
  'web/postcss.config.mjs': `export default { plugins: { '@tailwindcss/postcss': {} } }\n`,
  'web/tsconfig.json': json({
    compilerOptions: {
      target: 'ES2022',
      lib: ['dom', 'dom.iterable', 'esnext'],
      module: 'esnext',
      moduleResolution: 'bundler',
      strict: true,
      noEmit: true,
      jsx: 'react-jsx',
      skipLibCheck: true,
      esModuleInterop: true,
      isolatedModules: true,
      resolveJsonModule: true,
      allowJs: true,
      incremental: true,
      plugins: [{ name: 'next' }],
    },
    include: ['**/*.ts', '**/*.tsx', '.next/types/**/*.ts', '.next/dev/types/**/*.ts'],
    exclude: ['node_modules'],
  }),
  'web/app/globals.css': `@import 'tailwindcss';\n`,
  'web/app/layout.tsx': `import './globals.css'
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html> }
`,
  'web/app/page.tsx': `import 'server-only'
import { Redis } from 'ioredis'
import { randomPKCECodeVerifier } from 'openid-client'
export const dynamic = 'force-dynamic'
export default function Page() { return <main className="p-4">verify-ok {typeof Redis} {randomPKCECodeVerifier().length > 0 ? 'pkce' : ''}</main> }
`,
  'api/package.json': json({
    name: 'api',
    private: true,
    type: 'module',
    scripts: { build: 'prisma generate && tsc -p .', start: 'node dist/main.js' },
    dependencies: {
      ...deps('api'),
      typescript: plan.packages.typescript.version,
      '@types/node': plan.packages['@types/node'].version,
    },
  }),
  'api/tsconfig.json': nodeTs,
  'api/prisma.config.ts': `import { defineConfig } from 'prisma/config'
export default defineConfig({ schema: 'schema.prisma', datasource: { url: 'postgresql://unused:unused@127.0.0.1:1/unused' } })
`,
  'api/schema.prisma': `generator client {
  provider = "prisma-client"
  output   = "src/generated"
}
datasource db {
  provider = "postgresql"
}
model Thing {
  id String @id @default(uuid())
}
`,
  'api/src/main.ts': `import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { pino } from 'pino'
import { pinoHttp } from 'pino-http'
import { CognitoJwtVerifier } from 'aws-jwt-verify'
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider'
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi'
import swagger from 'swagger-ui-express'
import { PrismaPg } from '@prisma/adapter-pg'
import { SignJWT } from 'jose'
import pg from 'pg'
import { z } from 'zod'
import { PrismaClient } from './generated/client.js'
extendZodWithOpenApi(z)
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: 'postgresql://x:x@127.0.0.1:1/x' }) })
const loaded = [CognitoJwtVerifier, CognitoIdentityProviderClient, swagger, SignJWT, pg.Pool, db.thing].every(Boolean)
const app = express()
app.use(helmet(), rateLimit({ limit: 100 }), pinoHttp({ logger: pino({ level: 'silent' }) }))
app.get('/', (_req, res) => { res.json({ status: loaded ? 'verify-ok' : 'missing' }) })
app.listen(Number(process.env.PORT), '127.0.0.1')
`,
  'worker/package.json': json({
    name: 'worker',
    private: true,
    type: 'module',
    scripts: { build: 'tsc -p .', start: 'node dist/main.js' },
    dependencies: {
      ...deps('worker'),
      typescript: plan.packages.typescript.version,
      '@types/node': plan.packages['@types/node'].version,
    },
  }),
  'worker/tsconfig.json': nodeTs,
  'worker/src/main.ts': `import http from 'node:http'
import { Queue } from 'bullmq'
import { strict } from 'chrono-node'
import { selectOne } from 'css-select'
import { textContent } from 'domutils'
import { parseDocument } from 'htmlparser2'
import { Redis } from 'ioredis'
import { pino } from 'pino'
import PostalMime from 'postal-mime'
import { Resend } from 'resend'
import { z } from 'zod'
const match = selectOne('p.name', parseDocument('<div><p class="name">verify-ok</p></div>'))
const text = match ? textContent(match) : 'missing'
const mail = await PostalMime.parse('Subject: =?utf-8?q?8_January?=\\r\\n\\r\\nHello')
const day = strict.parseDate(mail.subject ?? '', new Date(2027, 0, 4))?.getDate()
const loaded = [Queue, Redis, pino, Resend, z, day === 8].every(Boolean)
http.createServer((_req, res) => res.end(loaded ? text : 'missing')).listen(Number(process.env.PORT), '127.0.0.1')
`,
}

function writeWorkspace() {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(app, name)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content)
  }
}

const lockHash = (dir) =>
  createHash('sha256')
    .update(fs.readFileSync(path.join(dir, 'pnpm-lock.yaml')))
    .digest('hex')
const pnpm = (args) => `corepack pnpm@${plan.pnpm} ${args}`

/** Copies manifests, sources and the lockfile only, so no installed files leak into the copy. */
function copyClean(name) {
  const target = path.join(work, name)
  for (const file of [...Object.keys(files), 'pnpm-lock.yaml']) {
    fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true })
    fs.copyFileSync(path.join(app, file), path.join(target, file))
  }
  return target
}

const frozenInstall = (cwd, storeName) =>
  run(pnpm(`install --frozen-lockfile --store-dir "${path.join(work, storeName)}"`), { cwd })

/** Resolves the lockfile with strict peers, then does the first install from an empty store. */
async function install() {
  const resolved = await run(pnpm('install --lockfile-only --no-frozen-lockfile'))
  record(
    'Peer dependencies',
    resolved.code === 0,
    resolved.code === 0
      ? `strict resolution has no conflicts; ${Object.keys(plan.overrides).length} security overrides, no peer overrides`
      : tail(resolved.out, 40),
  )
  if (resolved.code !== 0) return false
  lock = lockHash(app)
  const first = await frozenInstall(app, '.store-1')
  record(
    'Runtime',
    first.code === 0 && process.versions.node === plan.node,
    first.code === 0
      ? `engine-strict install on Node ${process.versions.node} (${process.platform}), pinned ${plan.node}`
      : tail(first.out, 40),
  )
  return first.code === 0
}

/** The second install, in a separate folder with its own empty store. */
async function installAgain() {
  const dir = copyClean('second')
  const again = await frozenInstall(dir, '.store-2')
  const same = lockHash(dir) === lock && lockHash(app) === lock
  record(
    'Clean install',
    again.code === 0 && same,
    again.code !== 0
      ? tail(again.out)
      : same
        ? 'two installs, each from an empty store with a frozen lockfile; lockfile unchanged'
        : 'the lockfile changed',
  )
}

async function audit() {
  const { out } = await run(pnpm('audit --json'))
  let report
  try {
    report = JSON.parse(out.slice(out.indexOf('{')))
  } catch {
    return record('Vulnerabilities', false, `the audit gave no readable report: ${tail(out, 5)}`)
  }
  if (!report.metadata?.vulnerabilities)
    return record('Vulnerabilities', false, `unexpected audit report: ${out.slice(0, 300)}`)
  const today = new Date().toISOString().slice(0, 10)
  const accepted = new Set(plan.acceptedAdvisories.filter((a) => a.revisit >= today).map((a) => a.id))
  const found = Object.values(report.advisories ?? {}).map((a) => ({
    id: a.github_advisory_id ?? String(a.id),
    severity: a.severity,
    module: a.module_name,
    title: a.title,
    path: a.findings?.[0]?.paths?.[0],
  }))
  const open = found.filter((a) => !accepted.has(a.id))
  const blocking = open.filter((a) => ['high', 'critical'].includes(a.severity))
  for (const a of open) console.log(`      ${a.severity} ${a.module}: ${a.title} (${a.id}) via ${a.path}`)
  record(
    'Vulnerabilities',
    blocking.length === 0,
    `${blocking.length} high or critical open, ${open.length - blocking.length} lower open, ${found.length - open.length} accepted with a reason`,
  )
}

async function answers(workspace, port, args = '') {
  const child = spawn(`corepack pnpm@${plan.pnpm} --dir ${workspace} run start ${args}`, {
    cwd: app,
    shell: true,
    env: { ...process.env, PORT: String(port) },
  })
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  try {
    for (let i = 0; i < 60; i++) {
      const text = await fetch(`http://127.0.0.1:${port}/`).then(
        (r) => r.text(),
        () => '',
      )
      if (text.includes('verify-ok')) return ''
      await new Promise((r) => setTimeout(r, 500))
    }
    return `${workspace} did not answer: ${tail(log, 10)}`
  } finally {
    kill(child)
  }
}

async function builds() {
  const commands = {
    'SPA build': pnpm('--dir spa run build'),
    'Storybook build': pnpm('--dir spa run storybook'),
    'Next build': pnpm('--dir web run build'),
    'API build': pnpm('--dir api run build'),
    'Worker build': pnpm('--dir worker run build'),
    'Unit test': pnpm('exec vitest run'),
  }
  const outcomes = await Promise.all(Object.entries(commands).map(async ([name, c]) => [name, await run(c)]))
  const failed = outcomes.filter(([, r]) => r.code !== 0)
  record(
    'Production builds',
    failed.length === 0,
    failed.map(([n, r]) => `${n}:\n${tail(r.out)}`).join('\n') || Object.keys(commands).join(', '),
  )
  const lint = await run(pnpm('exec eslint bad.tsx'))
  const rules = ['jsx-a11y-x/alt-text', '@next/next/no-img-element']
  const missing = rules.filter((r) => !lint.out.includes(r))
  record(
    'Lint',
    lint.code === 1 && missing.length === 0,
    missing.length
      ? `did not report ${missing}: ${tail(lint.out)}`
      : 'the accessibility and Next rules catch a known mistake',
  )
  if (failed.length) return
  const problems = (
    await Promise.all([answers('web', 43101), answers('api', 43102), answers('worker', 43103)])
  ).filter(Boolean)
  record(
    'Servers start',
    problems.length === 0,
    problems.join('\n') || 'web, API and worker start and answer',
  )
}

async function linux() {
  if (flags.has('--no-linux'))
    return record('Linux image', false, 'skipped with --no-linux; the set is not fully proven')
  const inside = [
    'cp -r /src /app && cd /app && export CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0',
    `corepack enable && pnpm install --frozen-lockfile`,
    '(pnpm --dir spa run build & A=$!; pnpm --dir web run build & B=$!; pnpm --dir api run build & C=$!; pnpm --dir worker run build & D=$!; wait $A && wait $B && wait $C && wait $D)',
  ].join(' && ')
  const clean = copyClean('linux')
  const image = `node:${plan.node}-bookworm-slim`
  const r = await run(
    `docker run --rm -v "${clean}:/src:ro" ${image} bash -c "${inside.replaceAll('$', process.platform === 'win32' ? '$' : '\\$')}"`,
  )
  record(
    'Linux image',
    r.code === 0,
    r.code === 0 ? `frozen install and all builds pass in ${image}` : tail(r.out, 40),
  )
}

function writeReport(ok) {
  const today = new Date().toISOString().slice(0, 10)
  plan.lastRun = { date: today, ok, node: process.versions.node, platform: process.platform, results }
  if (ok) for (const p of Object.values(plan.packages)) p.verified = `${p.version} on ${today}`
  fs.writeFileSync(file, JSON.stringify(plan, null, 2) + '\n')
  const rows = Object.entries(plan.packages)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, p]) => `| ${n} | ${p.version} | ${p.phase} | ${p.verified ?? 'not yet'} |`)
  const cell = (text) => text.replaceAll('|', '\\|').replaceAll('\n', '<br>')
  const accepted = plan.acceptedAdvisories.map(
    (a) => `- ${a.id} (${a.package}, ${a.severity}): ${a.reason} Revisit by ${a.revisit}.`,
  )
  const overrides = Object.entries(plan.overrides).map(([n, o]) => `- \`${n}\` is ${o.version}: ${o.reason}`)
  fs.writeFileSync(
    path.join(root, 'docs/dependencies.md'),
    `# Dependencies

Generated by \`scripts/verify-deps.mjs\` from \`docs/dependencies.json\`. Do not edit by hand.

Node ${plan.node}, pnpm ${plan.pnpm}. Last run ${today}: **${ok ? 'passed' : 'failed'}**.

| Check | Result | Detail |
| --- | --- | --- |
${results.map((r) => `| ${r.check} | ${r.ok ? 'pass' : 'FAIL'} | ${cell(r.detail)} |`).join('\n')}

## Security overrides

${overrides.join('\n') || 'None.'}

## Accepted advisories

${accepted.join('\n') || 'None.'}

## Packages

A package is proven as part of the whole set, but enters a workspace only in the phase that uses it.

| Package | Version | First used | Verified |
| --- | --- | --- | --- |
${rows.join('\n')}
`,
  )
}

console.log(`Working in ${work}`)
fs.mkdirSync(app, { recursive: true })
writeWorkspace()
const [, installed] = await Promise.all([availability(), install()])
if (installed) await Promise.all([audit(), builds(), installAgain(), linux()])
const ok = installed && results.every((r) => r.ok)
writeReport(ok)
if (!flags.has('--keep')) fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 })
console.log(`${ok ? 'Verified' : 'NOT verified'} in ${Math.round((Date.now() - started) / 1000)}s`)
process.exit(ok ? 0 : 1)
