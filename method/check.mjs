// Runs the rule checks. Usage:
//   node method/check.mjs [--only name,name] [--root dir] [--base ref] [--quiet]
//   node method/check.mjs --commit-msg <file>     used by the commit-msg hook
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import * as code from './checks/code.mjs'
import * as work from './checks/work.mjs'
import { baseRef, changedFiles, git, listFiles, loadRules, repoRoot } from './lib.mjs'
import { drift } from './sync.mjs'

export const checks = {
  ...pick(code, [
    'boundaries',
    'testNames',
    'testsChanged',
    'scenarios',
    'stubs',
    'dependencies',
    'migrations',
    'sources',
    'environments',
    'publicSafe',
  ]),
  ...pick(work, ['authors', 'separation', 'branch', 'learning', 'evidence']),
  generated: (ctx) =>
    drift(ctx.root).map((file) => ({
      rule: 'METHOD-1',
      file,
      line: 1,
      message: 'does not match its source in method/; run node method/sync.mjs',
    })),
}
function pick(module, names) {
  return Object.fromEntries(names.map((n) => [n, module[n]]))
}

export function context(root, wantedBase) {
  const base = baseRef(root, wantedBase)
  return { root, base, rules: loadRules(), files: listFiles(root), changed: changedFiles(root, base) }
}

export function runChecks(ctx, names = Object.keys(checks)) {
  return names.flatMap((name) => {
    if (!checks[name]) throw new Error(`no check is called "${name}"`)
    return checks[name](ctx)
  })
}

export function report(findings, rules) {
  const byId = new Map(rules.rules.map((r) => [r.id, r]))
  const ids = [...new Set(findings.map((f) => f.rule))]
  return ids
    .map((id) => {
      const mine = findings.filter((f) => f.rule === id)
      const label = mine.every((f) => f.level === 'warn') ? 'WARN' : 'FAIL'
      const rule = byId.get(id)
      return [
        `${label} ${id} ${rule.title}`,
        ...mine.map((f) => `  ${f.file}:${f.line}  ${f.message}`),
        `  Fix: ${rule.fix}`,
      ].join('\n')
    })
    .join('\n\n')
}

function commitMessage(file) {
  const text = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .join('\n')
  const problems = work.creditLines(text).map((l) => `credit line: "${l}"`)
  for (const name of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']) {
    const who = git(process.cwd(), ['var', name])
    if (work.isAiIdentity(who)) problems.push(`${name} names an AI tool`)
    if (work.isPrivateIdentity(who)) {
      problems.push(
        `${name} has a private email address, and commits here are public. Set the GitHub noreply address with: git config user.email`,
      )
    }
  }
  if (!problems.length) return 0
  console.error(
    `AUTHOR-1 Joshua is the only author and committer, under a public address.\n${problems.map((p) => `  ${p}`).join('\n')}\n  Fix: remove it and commit again.`,
  )
  return 1
}

function main(argv) {
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined)
  if (value('--commit-msg')) return commitMessage(value('--commit-msg'))
  const root = path.resolve(value('--root') ?? repoRoot)
  const wanted = value('--base')
  const ctx = context(root, wanted)
  if (wanted && !ctx.base) {
    console.error(`Cannot compare with ${wanted}: that commit is not here. Fetch it and run again.`)
    return 2
  }
  const names = value('--only')?.split(',')
  const findings = runChecks(ctx, names)
  const text = report(findings, ctx.rules)
  if (text) console.log(text)
  const failures = findings.filter((f) => f.level !== 'warn').length
  if (!argv.includes('--quiet')) {
    const ran = names ?? Object.keys(checks)
    console.log(
      `${text ? '\n' : ''}${ran.length} checks, ${ctx.files.length} files: ${failures} failure(s), ${findings.length - failures} warning(s)`,
    )
  }
  return failures ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exit(main(process.argv.slice(2)))
