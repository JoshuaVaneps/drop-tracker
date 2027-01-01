// Each check is given a known violation in a throwaway folder and must report it, and a clean case it must accept.
// Checks that read git history are in history.test.mjs.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { runChecks } from '../check.mjs'
import { testTitles } from '../checks/code.mjs'
import { creditLines, learningProblems } from '../checks/work.mjs'
import { globToRegExp, loadRules, stripComments } from '../lib.mjs'

const made = []
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })))

const run = (ctx, check) => runChecks(ctx, [check])

function files(set, branch) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-method-'))
  made.push(root)
  for (const [name, content] of Object.entries(set)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    fs.writeFileSync(path.join(root, name), typeof content === 'string' ? content : JSON.stringify(content))
  }
  return { root, base: null, rules: loadRules(), files: Object.keys(set), changed: Object.keys(set), branch }
}
const rules = (root, check) => run(root, check).map((f) => f.rule)

const BOUNDARIES = [
  ['ARCH-1', 'apps/spa/src/a.ts', "fetch('http://localhost:8080/x')", "fetch('/api/v1/x')"],
  [
    'ARCH-2',
    'apps/web/lib/a.ts',
    "import { x } from '@drop-tracker/db'",
    "import { x } from '@drop-tracker/domain'",
  ],
  ['ARCH-2', 'packages/ui/a.ts', "import fs from 'node:fs'", "import { x } from 'react'"],
  ['ARCH-3', 'apps/worker/src/a.ts', 'await fetch(url)', 'await adapter.fetchAndParse(context)'],
  ['ARCH-3', 'apps/worker/src/b.ts', "import { load } from 'cheerio'", "import { Queue } from 'bullmq'"],
  [
    'ARCH-3',
    'apps/worker/src/c.ts',
    "import { gmail } from '@googleapis/gmail'",
    "import { Queue } from 'bullmq'",
  ],
  [
    'ARCH-3',
    'apps/worker/src/d.ts',
    "import PostalMime from 'postal-mime'",
    "import { readMessage } from '@drop-tracker/adapters'",
  ],
  ['ARCH-4', 'packages/domain/src/a.ts', 'const t = Date.now()', 'const t = now'],
  ['ARCH-4', 'packages/domain/src/b.ts', "const r = await fetch('/x')", 'const r = prefetched'],
  ['ARCH-4', 'packages/domain/src/c.ts', 'const x: any = 1', 'const x: unknown = 1'],
  ['ARCH-5', 'apps/api/src/a.ts', "import pg from 'pg'", "import { createDatabase } from '@drop-tracker/db'"],
  ['ARCH-5', 'packages/db/src/a.ts', 'db.$queryRawUnsafe(sql)', 'db.$queryRaw`select 1`'],
  ['ARCH-6', 'apps/api/src/b.ts', "import { Resend } from 'resend'", "import express from 'express'"],
  [
    'SRC-1',
    'apps/worker/src/c.ts',
    "const u = 'https://www.fabletics.com/men'",
    "const u = 'https://shop.example/men'",
  ],
  ['SEC-1', 'apps/api/src/routes/a.ts', 'process.env.DATABASE_URL', 'config.DATABASE_URL'],
  ['SEC-1', '.env.example', 'NEXT_PUBLIC_API_KEY=', 'API_KEY='],
]
for (const [rule, file, bad, good] of BOUNDARIES) {
  test(`METHOD-1 the ${rule} check refuses, in ${file}: ${bad}`, () => {
    assert.deepEqual(rules(files({ [file]: bad }), 'boundaries'), [rule])
    assert.deepEqual(rules(files({ [file]: good }), 'boundaries'), [])
    if (file !== '.env.example')
      assert.deepEqual(
        rules(files({ [file]: `// ${bad}` }), 'boundaries'),
        [],
        'a comment is not a violation',
      )
  })
}

test('TEST-1 a test must name what it proves, itself or through its describe', () => {
  const file = 'packages/domain/src/a.test.ts'
  assert.deepEqual(rules(files({ [file]: "test('works', () => {})" }), 'testNames'), ['TEST-1'])
  assert.deepEqual(
    rules(files({ [file]: "describe('SCN-01 x', () => { test('works', () => {}) })" }), 'testNames'),
    [],
  )
  assert.deepEqual(
    rules(files({ [file]: "describe('SCN-01 x', () => {})\ntest('works', () => {})" }), 'testNames'),
    ['TEST-1'],
  )
  assert.deepEqual(rules(files({ [file]: "test.each([[1, 'a']])('S01 %s', () => {})" }), 'testNames'), [])
  assert.deepEqual(rules(files({ [file]: 'const nothing = 1' }), 'testNames'), ['TEST-1'])
})

test('TEST-1 sample code inside a string is not a test', () => {
  assert.deepEqual(testTitles(`const sample = "describe('x', () => { test('works', () => {}) })"`), [])
})

test('TEST-1 titles are read from tables that span lines', () => {
  const source = "test.each([\n  ['a (b)', { x: [1] }],\n])('FE-01 %s', () => {})"
  assert.deepEqual(
    testTitles(source).map((t) => t.title),
    ['FE-01 %s'],
  )
})

test('TEST-3 code without a test change is a warning, not a failure', () => {
  const [found] = run(files({ 'packages/domain/src/a.ts': 'export const a = 1' }), 'testsChanged')
  assert.equal(found.level, 'warn')
  assert.deepEqual(
    run(files({ 'packages/domain/src/a.ts': 'x', 'packages/domain/src/a.test.ts': 'y' }), 'testsChanged'),
    [],
  )
})

test('TEST-4 a scenario cannot say built without a test, or be left without a work item', () => {
  const list = (s) => ({ 'work/scenarios.json': { scenarios: [s] } })
  assert.deepEqual(rules(files(list({ id: 'SCN-01', status: 'built' })), 'scenarios'), ['TEST-4'])
  assert.deepEqual(rules(files(list({ id: 'SCN-01', status: 'not-built' })), 'scenarios'), ['TEST-4'])
  assert.deepEqual(
    rules(files(list({ id: 'SCN-01', status: 'not-built', workItem: 'P3-02' })), 'scenarios'),
    [],
  )
  const proved = {
    ...list({ id: 'SCN-01', status: 'built' }),
    'packages/domain/src/a.test.ts': "test('SCN-01 x', () => {})",
  }
  assert.deepEqual(rules(files(proved), 'scenarios'), [])
})

test('TEST-2 every fake has a row, and every active row has a fake', () => {
  const table = (id) => `| Id | Fake | Status |\n| --- | --- | --- |\n| ${id} | shop | active |\n`
  assert.deepEqual(rules(files({ 'STUBS.md': '', 'packages/testing/src/a.ts': '// STUB(S99)' }), 'stubs'), [
    'TEST-2',
  ])
  assert.deepEqual(rules(files({ 'STUBS.md': table('S01') }), 'stubs'), ['TEST-2'])
  assert.deepEqual(
    rules(files({ 'STUBS.md': table('S01'), 'packages/testing/src/a.ts': '// STUB(S01)' }), 'stubs'),
    [],
  )
})

test('DEP-1 a dependency must be planned, at that version, and proven', () => {
  const ledger = (entry, ok = true) => ({
    'docs/dependencies.json': { lastRun: { ok }, packages: { left: entry } },
  })
  const uses = (version) => ({
    'apps/api/package.json': { dependencies: { left: version, local: 'workspace:*' } },
  })
  const good = { version: '1.0.0', verified: '1.0.0 on 2027-01-01' }
  assert.deepEqual(rules(files({ ...ledger(good), ...uses('1.0.0') }), 'dependencies'), [])
  assert.deepEqual(rules(files({ ...ledger(good), ...uses('^1.0.0') }), 'dependencies'), ['DEP-1'])
  assert.deepEqual(rules(files({ ...ledger({ version: '1.0.0' }), ...uses('1.0.0') }), 'dependencies'), [
    'DEP-1',
  ])
  assert.deepEqual(rules(files({ ...ledger(good, false), ...uses('1.0.0') }), 'dependencies'), ['DEP-1'])
  assert.deepEqual(
    rules(
      files({ ...ledger(good), 'package.json': { devDependencies: { right: '1.0.0' } } }),
      'dependencies',
    ),
    ['DEP-1'],
  )
})

test('DATA-3 a schema change brings its migration', () => {
  const schema = { 'packages/db/prisma/schema.prisma': 'b' }
  assert.deepEqual(rules(files(schema), 'migrations'), ['DATA-3'])
  assert.deepEqual(
    rules(files({ ...schema, 'packages/db/prisma/migrations/2/migration.sql': 'b' }), 'migrations'),
    [],
  )
})

test('SRC-1 a live source needs an approved record', () => {
  const code = { 'packages/adapters/src/sources/shop/index.ts': 'x' }
  assert.deepEqual(rules(files(code), 'sources'), ['SRC-1'])
  assert.deepEqual(rules(files({ ...code, 'docs/sources/shop.md': 'Status: not approved' }), 'sources'), [
    'SRC-1',
  ])
  assert.deepEqual(
    rules(files({ ...code, 'docs/sources/shop.md': '# Shop\nStatus: approved on 2027-01-01' }), 'sources'),
    [],
  )
})

test('INFRA-2 an environment needs an owner, an expiry date and a cost', () => {
  const tf = { 'infra/environments/dev/main.tf': 'x' }
  const env = { owner: 'Joshua', expires_at: '2027-05-01', monthly_estimate_usd: 210 }
  assert.deepEqual(rules(files(tf), 'environments'), ['INFRA-2'])
  assert.deepEqual(
    rules(
      files({ ...tf, 'infra/environments/dev/environment.json': { ...env, expires_at: 'soon' } }),
      'environments',
    ),
    ['INFRA-2'],
  )
  assert.deepEqual(
    rules(files({ ...tf, 'infra/environments/dev/environment.json': env }), 'environments'),
    [],
  )
})

test('SEC-1 nothing private is committed, and the finding does not repeat the value', () => {
  for (const text of [
    'write to sam@private-mail.zz',
    'arn:aws:iam::123456789012:role/x',
    `AKIA${'A'.repeat(16)}`,
    `ghp_${'a'.repeat(30)}`,
    'C:\\Users\\sam\\x',
    '/c/Users/sam/x',
  ]) {
    const [found] = run(files({ 'docs/a.md': text }), 'publicSafe')
    assert.equal(found?.rule, 'SEC-1', text)
    assert.ok(!found.message.includes('sample'))
  }
  assert.deepEqual(
    rules(
      files({ 'docs/a.md': 'user@example.com, 1+x@users.noreply.github.com, git@github.com:a/b' }),
      'publicSafe',
    ),
    ['SEC-1'],
  )
  assert.deepEqual(
    rules(files({ 'docs/a.md': 'user@example.com and 1+x@users.noreply.github.com' }), 'publicSafe'),
    [],
  )
  assert.deepEqual(rules(files({ '.env': 'A=1' }), 'publicSafe'), ['SEC-1'])
})

test('AUTHOR-1 credit lines are found and ordinary mentions are not', () => {
  for (const line of [
    'Co-Authored-By: Claude Opus <noreply@anthropic.com>',
    'co-authored-by: Codex <x@openai.com>',
    '\u{1F916} Generated with [Claude Code](https://claude.com)',
    'Written by Claude',
    'Built with Codex',
    'https://claude.ai/code/session_123',
    'Created by an AI',
  ])
    assert.equal(creditLines(`fix\n\n${line}`).length > 0, true, line)
  for (const line of [
    'add Codex hook adapter',
    'Claude Code reads .claude/skills',
    'Co-Authored-By: Sam Example <sam@example.com>',
    'docs: how Claude is used',
  ]) {
    assert.deepEqual(creditLines(line), [], line)
  }
})

test('METHOD-1 rules and product code do not change together', () => {
  assert.deepEqual(rules(files({ 'method/rules.json': 'x', 'apps/api/a.ts': 'x' }), 'separation'), [
    'METHOD-1',
  ])
  assert.deepEqual(rules(files({ 'method/rules.json': 'x', 'docs/a.md': 'x' }), 'separation'), [])
  assert.deepEqual(rules(files({ 'apps/api/a.ts': 'x', 'work/STATUS.md': 'x' }), 'separation'), [])
})

test('METHOD-1 a hand-edited generated skill is reported', () => {
  const source = { 'method/skills/a/SKILL.md': '---\nname: a\ndescription: b\n---\nBody' }
  assert.equal(run(files(source), 'generated').length, 2)
  assert.equal(run(files({ ...source, '.claude/skills/extra/SKILL.md': 'x' }), 'generated').length, 3)
})

test('WORK-1 a branch without a work item or brief is a warning', () => {
  assert.equal(run(files({ a: '1' }, 'quick-fix'), 'branch')[0].level, 'warn')
  assert.equal(run(files({ a: '1' }, 'feat/P2-01-x'), 'branch')[0].level, 'warn')
  assert.deepEqual(run(files({ 'work/P2-01/brief.md': 'x' }, 'feat/P2-01-x'), 'branch'), [])
})

const answers = Array.from(
  { length: 7 },
  (_, i) => `## ${i + 1}. Question\n${'An answer with enough words in it. '.repeat(2)}`,
).join('\n\n')
const own = `## In my own words\n${'I would explain it like this to a colleague. '.repeat(2)}`

test('LEARN-1 a slice cannot close with an empty or unfinished learning document', () => {
  const done = { 'work/P2-01/brief.md': 'Status: done' }
  assert.deepEqual(rules(files(done), 'learning'), ['LEARN-1'])
  assert.deepEqual(rules(files({ ...done, 'work/P2-01/learning.md': '' }), 'learning').length, 8)
  assert.deepEqual(
    learningProblems(
      `${answers}\n\n## In my own words\n<!-- Joshua writes this part, in their own words, not the agent -->`,
    ),
    ['"In my own words" is empty; only Joshua writes it'],
  )
  assert.deepEqual(
    rules(files({ ...done, 'work/P2-01/learning.md': `${answers}\n\n${own}` }), 'learning'),
    [],
  )
  assert.deepEqual(rules(files({ 'work/P2-01/brief.md': 'Status: in-progress' }), 'learning'), [])
})

test('LEARN-1 and SHOW-1 a milestone needs its assessment and its presentation row', () => {
  const done = { 'work/P2/brief.md': 'Status: done' }
  assert.deepEqual(rules(files(done), 'learning'), ['LEARN-1', 'SHOW-1'])
  const closed = {
    ...done,
    'work/P2/assessment.md': 'Result: passed on 2027-02-01',
    'docs/presentation/index.md': '| P2        | diagram |',
  }
  assert.deepEqual(rules(files(closed), 'learning'), [])
  assert.deepEqual(rules(files({ ...closed, 'work/P2/assessment.md': 'Result: not taken' }), 'learning'), [
    'LEARN-1',
  ])
})

test('METHOD-1 every rule is complete and every pattern compiles', () => {
  const { rules: all } = loadRules()
  assert.equal(new Set(all.map((r) => r.id)).size, all.length)
  for (const rule of all) {
    for (const field of ['title', 'enforced', 'why', 'fix'])
      assert.ok(rule[field], `${rule.id} has no ${field}`)
    for (const ban of rule.bans ?? [])
      for (const p of ban.patterns ?? []) assert.doesNotThrow(() => new RegExp(p.replace('(?i)', '')))
  }
})

test('METHOD-1 the pattern and comment helpers behave', () => {
  assert.ok(globToRegExp('**/*.{test,spec}.ts').test('a/b.spec.ts'))
  assert.ok(globToRegExp('**/package.json').test('package.json'))
  assert.ok(!globToRegExp('apps/*/src/main.ts').test('apps/a/b/src/main.ts'))
  assert.equal(stripComments("a // b\n'http://x' /* c */").replace(/ +/g, ' '), "a \n'http://x' ")
})
