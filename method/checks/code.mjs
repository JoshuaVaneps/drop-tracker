// Checks on source files: boundaries, test names, stubs, dependencies, migrations, sources, private details.
import fs from 'node:fs'
import path from 'node:path'
import { git, isCode, isTest, lineOf, matches, readJson, stripComments } from '../lib.mjs'

const read = (ctx, file) => fs.readFileSync(path.join(ctx.root, file), 'utf8')
const has = (ctx, file) => fs.existsSync(path.join(ctx.root, file))

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g

const importMatches = (name, banned) =>
  banned.endsWith('/*')
    ? name.startsWith(banned.slice(0, -1))
    : name === banned ||
      name.startsWith(`${banned}/`) ||
      (banned.endsWith(':*') && name.startsWith(banned.slice(0, -1)))

/** `(?i)` at the start of a pattern makes it case-insensitive. */
const toRegExp = (p) => (p.startsWith('(?i)') ? new RegExp(p.slice(4), 'gi') : new RegExp(p, 'g'))

/** ARCH-*, SRC-1, SEC-1: the bans written as data in rules.json. */
export function boundaries(ctx) {
  const found = []
  const bans = ctx.rules.rules.flatMap((rule) => (rule.bans ?? []).map((ban) => ({ rule, ban })))
  for (const file of ctx.files) {
    const mine = bans.filter(({ ban }) => matches(file, ban.in) && !matches(file, ban.except))
    if (!mine.length || !(isCode(file) || file === '.env.example')) continue
    const source = stripComments(read(ctx, file))
    const imports = [...source.matchAll(IMPORT)].map((m) => ({ name: m[2], line: lineOf(source, m.index) }))
    for (const { rule, ban } of mine) {
      for (const { name, line } of imports) {
        if ((ban.imports ?? []).some((b) => importMatches(name, b))) {
          found.push({ rule: rule.id, file, line, message: `imports ${name}: ${ban.message}` })
        }
      }
      for (const pattern of ban.patterns ?? []) {
        for (const m of source.matchAll(toRegExp(pattern))) {
          found.push({
            rule: rule.id,
            file,
            line: lineOf(source, m.index),
            message: `${m[0].trim()}: ${ban.message}`,
          })
        }
      }
    }
  }
  return found
}

export const TEST_ID =
  /\b(?:(?:FE|BE|AWS|DO|SCN|ARCH|DATA|SRC|SEC|INFRA|METHOD|DEP|TEST|AUTHOR|WORK|LEARN|SHOW|EVID)-\d{1,2}|S\d{2}|P\d{1,2}-\d{2})\b/
const STRING = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g
const TEST_CALL = /(?<![.\w])(describe|test|it)((?:\.\w+)*)\s*(?=\()/g
const TITLE = /^\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*)\1/

/** Every test title in a file, with the titles of the describe blocks around it. */
export function testTitles(source) {
  const text = stripComments(source)
  const strings = [...text.matchAll(STRING)].map((m) => [m.index, m.index + m[0].length])
  const calls = []
  for (const m of text.matchAll(TEST_CALL)) {
    if (strings.some(([from, to]) => from < m.index && m.index < to)) continue // sample code in a string
    let open = m.index + m[0].length
    // test.each(table)('title', ...): the title is in the second pair of brackets.
    if (/\.(each|for|skipIf|runIf)$/.test(m[2])) open = closing(text, open) + 1
    const title = TITLE.exec(text.slice(open))?.[2]
    if (title === undefined) continue
    calls.push({
      describe: m[1] === 'describe' || m[2].includes('.describe'),
      title,
      index: m.index,
      end: closing(text, open),
    })
  }
  const blocks = calls.filter((c) => c.describe)
  return calls
    .filter((c) => !c.describe)
    .map((c) => ({
      title: [
        ...blocks.filter((b) => b.index < c.index && c.index < b.end).map((b) => b.title),
        c.title,
      ].join(' '),
      line: lineOf(text, c.index),
    }))
}

function closing(text, from) {
  let depth = 0
  let quote = null
  for (let i = text.indexOf('(', from); i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = null
    } else if (c === '"' || c === "'" || c === '`') quote = c
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return text.length
}

/** TEST-1 */
export function testNames(ctx) {
  const found = []
  for (const file of ctx.files.filter(isTest)) {
    const titles = testTitles(read(ctx, file))
    if (!titles.length)
      found.push({ rule: 'TEST-1', file, line: 1, message: 'no test found in this test file' })
    for (const { title, line } of titles) {
      if (!TEST_ID.test(title))
        found.push({ rule: 'TEST-1', file, line, message: `"${title}" names nothing it proves` })
    }
  }
  return found
}

/** TEST-3 (warns) */
export function testsChanged(ctx) {
  const code = ctx.changed.filter(
    (f) => /^(apps|packages)\//.test(f) && isCode(f) && !isTest(f) && !/\.config\./.test(f),
  )
  if (!code.length || ctx.changed.some(isTest)) return []
  return [
    {
      rule: 'TEST-3',
      file: code[0],
      line: 1,
      level: 'warn',
      message: `${code.length} code file(s) changed and no test did`,
    },
  ]
}

/** TEST-4 */
export function scenarios(ctx) {
  const file = 'work/scenarios.json'
  if (!has(ctx, file)) return []
  const found = []
  const list = readJson(path.join(ctx.root, file)).scenarios
  const proved = new Set(
    ctx.files
      .filter(isTest)
      .flatMap((f) => testTitles(read(ctx, f)).flatMap((t) => t.title.match(/\bSCN-\d{2}\b/g) ?? [])),
  )
  const known = new Set(list.map((s) => s.id))
  for (const s of list) {
    if (!['built', 'not-built', 'blocked'].includes(s.status)) {
      found.push({ rule: 'TEST-4', file, line: 1, message: `${s.id} has an unknown status "${s.status}"` })
    } else if (s.status === 'built' && !proved.has(s.id)) {
      found.push({
        rule: 'TEST-4',
        file,
        line: 1,
        message: `${s.id} says built, but no test name carries it`,
      })
    } else if (s.status !== 'built' && !s.workItem) {
      found.push({ rule: 'TEST-4', file, line: 1, message: `${s.id} is ${s.status} with no work item` })
    }
  }
  for (const id of proved) {
    if (!known.has(id))
      found.push({ rule: 'TEST-4', file, line: 1, message: `a test names ${id}, which is not a scenario` })
  }
  return found
}

/** STUBS.md against the STUB(Snn) markers in code. Reported under TEST-2, which owns the fakes. */
export function stubs(ctx) {
  if (!has(ctx, 'STUBS.md')) return []
  const rows = new Map(
    [...read(ctx, 'STUBS.md').matchAll(/^\| (S\d{2})\s*\|.*\|\s*(\w+)\s*\|\s*$/gm)].map((m) => [m[1], m[2]]),
  )
  const found = []
  const seen = new Set()
  for (const file of ctx.files.filter((f) => /^(apps|packages|tests|scripts)\//.test(f) && isCode(f))) {
    const source = read(ctx, file)
    for (const m of source.matchAll(/STUB\((S\d{2})\)/g)) {
      seen.add(m[1])
      const status = rows.get(m[1])
      if (status !== 'active') {
        found.push({
          rule: 'TEST-2',
          file,
          line: lineOf(source, m.index),
          message: `STUB(${m[1]}) has no active row in STUBS.md`,
        })
      }
    }
  }
  for (const [id, status] of rows) {
    if (status === 'active' && !seen.has(id)) {
      found.push({
        rule: 'TEST-2',
        file: 'STUBS.md',
        line: 1,
        message: `${id} is active, but no code carries STUB(${id})`,
      })
    }
  }
  return found
}

/** DEP-1 */
export function dependencies(ctx) {
  const ledger = 'docs/dependencies.json'
  if (!has(ctx, ledger)) return []
  const { packages, lastRun } = readJson(path.join(ctx.root, ledger))
  const found = []
  if (!lastRun?.ok)
    found.push({ rule: 'DEP-1', file: ledger, line: 1, message: 'the last verify-deps run did not pass' })
  for (const file of ctx.files.filter((f) => path.posix.basename(f) === 'package.json')) {
    const manifest = readJson(path.join(ctx.root, file))
    const all = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies }
    for (const [name, version] of Object.entries(all)) {
      if (String(version).startsWith('workspace:')) continue
      const entry = packages[name]
      if (!entry) found.push({ rule: 'DEP-1', file, line: 1, message: `${name} is not in ${ledger}` })
      else if (entry.version !== version) {
        found.push({
          rule: 'DEP-1',
          file,
          line: 1,
          message: `${name} is ${version}, but ${entry.version} was planned`,
        })
      } else if (!entry.verified?.startsWith(`${version} `)) {
        found.push({
          rule: 'DEP-1',
          file,
          line: 1,
          message: `${name}@${version} has no recorded verify-deps pass`,
        })
      }
    }
  }
  return found
}

/** DATA-3 */
export function migrations(ctx) {
  const dir = 'packages/db/prisma/migrations/'
  const found = []
  if (ctx.base) {
    const out = git(ctx.root, ['diff', '--name-status', ctx.base, '--', dir])
    for (const line of out.split('\n').filter(Boolean)) {
      const [status, file] = line.split('\t')
      if (status !== 'A' && !file.endsWith('migration_lock.toml')) {
        found.push({
          rule: 'DATA-3',
          file,
          line: 1,
          message: 'a merged migration was edited, moved or deleted',
        })
      }
    }
  }
  const schema = ctx.changed.find((f) => f === 'packages/db/prisma/schema.prisma')
  if (schema && !ctx.changed.some((f) => f.startsWith(dir))) {
    found.push({ rule: 'DATA-3', file: schema, line: 1, message: 'the schema changed without a migration' })
  }
  return found
}

/** SRC-1: a live source module needs an approved record. */
export function sources(ctx) {
  const found = []
  for (const file of ctx.files) {
    const slug = /^packages\/adapters\/src\/sources\/([\w-]+)/.exec(file)?.[1]
    if (!slug || slug === 'fake-retailer') continue
    const record = `docs/sources/${slug}.md`
    if (!has(ctx, record) || !/^Status: approved\b/m.test(read(ctx, record))) {
      found.push({ rule: 'SRC-1', file, line: 1, message: `${record} is missing or not approved` })
    }
  }
  return found
}

/** INFRA-2 */
export function environments(ctx) {
  const names = new Set(
    ctx.files.map((f) => /^infra\/environments\/([\w-]+)\/.*\.tf$/.exec(f)?.[1]).filter(Boolean),
  )
  const found = []
  for (const name of names) {
    const file = `infra/environments/${name}/environment.json`
    const env = has(ctx, file) ? readJson(path.join(ctx.root, file)) : {}
    const problems = [
      !env.owner && 'owner',
      !/^\d{4}-\d{2}-\d{2}$/.test(env.expires_at ?? '') && 'expires_at',
      typeof env.monthly_estimate_usd !== 'number' && 'monthly_estimate_usd',
    ].filter(Boolean)
    if (problems.length)
      found.push({ rule: 'INFRA-2', file, line: 1, message: `missing ${problems.join(', ')}` })
  }
  return found
}

const PRIVATE = [
  [
    /\b[\w.+-]+@(?!users\.noreply\.github\.com|example\.(?:com|org|test)|[\w.-]+\.(?:test|example|invalid)\b)[a-z0-9-]+\.[a-z]{2,}\b/gi,
    'an email address',
  ],
  [/\barn:aws[\w-]*:[\w-]*:[\w-]*:\d{12}:/g, 'an AWS account id'],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, 'an AWS access key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'a private key'],
  [/\b(?:ghp|gho|ghs|github_pat)_\w{20,}/g, 'a GitHub token'],
  [/\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/g, 'a Resend key'],
  [
    /(?:[A-Z]:\\{1,2}|\/[a-z]\/|\/)(?:Users|home)[\\/]{1,2}(?!runner\b|node\b|app\b|you\b)[A-Za-z][\w.-]*/g,
    'a personal folder path',
  ],
]
/** What kind of private detail a text holds, if any. Shared with the protective hook. */
export const privateDetails = (text) =>
  PRIVATE.flatMap(([re, what]) => [...text.matchAll(re)].map((m) => ({ what, index: m.index })))

/** SEC-1: the repo is public. Values are not printed, because CI logs are public too. */
export function publicSafe(ctx) {
  const found = []
  for (const file of ctx.files) {
    if (/(^|\/)\.env($|\.(?!example$))/.test(file) || file.startsWith('private/')) {
      found.push({ rule: 'SEC-1', file, line: 1, message: 'this file must never be committed' })
      continue
    }
    if (/\.(png|jpe?g|webp|gif|pdf|webm|ico|woff2?)$/.test(file) || file === 'pnpm-lock.yaml') continue
    if (file.startsWith('method/tests/')) continue // holds deliberate, invented samples
    const text = read(ctx, file)
    for (const { what, index } of privateDetails(text)) {
      found.push({ rule: 'SEC-1', file, line: lineOf(text, index), message: `contains ${what}` })
    }
  }
  return found
}
