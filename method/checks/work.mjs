// Checks on how the work is done: authorship, separation, branch and brief, learning, presentation, evidence.
import fs from 'node:fs'
import path from 'node:path'
import { currentBranch, git, matches, readJson, workId } from '../lib.mjs'
import { privateDetails } from './code.mjs'

const read = (ctx, file) => fs.readFileSync(path.join(ctx.root, file), 'utf8')
const has = (ctx, file) => fs.existsSync(path.join(ctx.root, file))

const AI = /\b(claude|anthropic|openai|codex|chatgpt|gpt-?\d|copilot|gemini|cursor)\b/i
const CREDIT = [
  [
    /^\s*(?:co-authored-by|signed-off-by|assisted-by|generated-by|co-developed-by)\s*:.*$/gim,
    (line) => AI.test(line) || /noreply@(anthropic|openai)/i.test(line),
  ],
  [
    /^.*\b(?:generated|written|created|made|authored|built|assisted)\s+(?:with|by|using)\s+\[?(?:claude|anthropic|openai|codex|chatgpt|copilot|gemini|cursor|an? ai)\b.*$/gim,
    () => true,
  ],
  [
    /https?:\/\/(?:www\.)?(?:claude\.(?:ai|com)\/(?:code|share|chat)|chatgpt\.com\/(?:share|codex|c)\b)\S*/gi,
    () => true,
  ],
  [/^.*\u{1F916}.*$/gimu, () => true],
]

/** Credit lines in a message. The tool's name alone is fine: "add Codex hook adapter" is not a credit. */
export function creditLines(text) {
  return CREDIT.flatMap(([re, test]) => [...text.matchAll(re)].map((m) => m[0].trim()).filter(test))
}
/** The repo is public, and so is every commit's email address. */
export const isPrivateIdentity = (identity) =>
  !/<noreply@github\.com>/.test(identity) && privateDetails(identity).length > 0
export const isAiIdentity = (identity) => AI.test(identity) || /noreply@(anthropic|openai)/i.test(identity)

/** AUTHOR-1: every commit since the base, and the pull request text when CI passes it in. */
export function authors(ctx) {
  const found = []
  const range = ctx.base ? `${ctx.base}..HEAD` : 'HEAD'
  const log = git(ctx.root, ['log', range, '--no-merges', '--format=%h%x1f%an <%ae>%x1f%cn <%ce>%x1f%B%x1e'])
  for (const entry of log.split('\x1e')) {
    const [sha, author, committer, body] = entry.trim().split('\x1f')
    if (!sha) continue
    for (const who of new Set([author, committer])) {
      if (isPrivateIdentity(who)) {
        found.push({
          rule: 'SEC-1',
          file: `commit ${sha}`,
          line: 1,
          message: 'carries a private email address',
        })
      }
      if (isAiIdentity(who))
        found.push({
          rule: 'AUTHOR-1',
          file: `commit ${sha}`,
          line: 1,
          message: `an AI tool is named as author or committer`,
        })
    }
    for (const line of creditLines(body ?? '')) {
      found.push({ rule: 'AUTHOR-1', file: `commit ${sha}`, line: 1, message: `credit line: "${line}"` })
    }
  }
  for (const line of creditLines(`${process.env.PR_TITLE ?? ''}\n${process.env.PR_BODY ?? ''}`)) {
    found.push({ rule: 'AUTHOR-1', file: 'pull request', line: 1, message: `credit line: "${line}"` })
  }
  return found
}

/** METHOD-1. CI runs this from main's copy, so a pull request cannot loosen it. */
export function separation(ctx) {
  const method = ctx.changed.filter((f) => matches(f, ctx.rules.methodPaths))
  const product = ctx.changed.filter((f) => matches(f, ctx.rules.productPaths))
  if (!method.length || !product.length) return []
  return [
    {
      rule: 'METHOD-1',
      file: method[0],
      line: 1,
      message: `this branch changes ${method.length} method file(s) and ${product.length} product file(s), such as ${product[0]}`,
    },
  ]
}

/** WORK-1 (warns) */
export function branch(ctx) {
  const name = ctx.branch ?? currentBranch(ctx.root)
  if (!name || ['main', 'HEAD'].includes(name)) return []
  const id = workId(name)
  if (!id)
    return [{ rule: 'WORK-1', file: name, line: 1, level: 'warn', message: 'the branch names no work item' }]
  if (!has(ctx, `work/${id}/brief.md`) && !has(ctx, `work/archive/${id}/brief.md`)) {
    return [
      { rule: 'WORK-1', file: name, line: 1, level: 'warn', message: `work/${id}/brief.md does not exist` },
    ]
  }
  return []
}

const statusOf = (text) => /^Status: ([\w-]+)/m.exec(text)?.[1]
const QUESTIONS = 7

/** LEARN-1 and SHOW-1: what a closed slice or milestone must have. */
export function learning(ctx) {
  const found = []
  const add = (rule, file, message) => found.push({ rule, file, line: 1, message })
  for (const file of ctx.files) {
    const m = /^work\/(archive\/)?(P\d{1,2}(?:-\d{2})?)\/brief\.md$/.exec(file)
    if (!m) continue
    const dir = path.posix.dirname(file)
    const id = m[2]
    const status = statusOf(read(ctx, file))
    if (!['planned', 'in-progress', 'blocked', 'done'].includes(status)) {
      add('LEARN-1', file, 'needs "Status: planned", "in-progress", "blocked" or "done"')
    }
    if (status !== 'done') continue
    if (id.includes('-')) {
      const doc = `${dir}/learning.md`
      if (!has(ctx, doc)) add('LEARN-1', doc, `${id} is done without a learning document`)
      else for (const problem of learningProblems(read(ctx, doc))) add('LEARN-1', doc, problem)
    } else {
      const doc = `${dir}/assessment.md`
      const result = has(ctx, doc)
        ? /^Result: (passed|waived) on \d{4}-\d{2}-\d{2}\b/m.test(read(ctx, doc))
        : false
      if (!result)
        add('LEARN-1', doc, `${id} is done, but its assessment is not "Result: passed|waived on YYYY-MM-DD"`)
      const index = 'docs/presentation/index.md'
      if (!has(ctx, index) || !new RegExp(`^\\| ${id}\\s*\\|`, 'm').test(read(ctx, index))) {
        add('SHOW-1', index, `${id} is done with nothing filed for the deck`)
      }
    }
  }
  return found
}

/** A learning document is complete when all seven answers and Joshua's own words are there. */
export function learningProblems(text) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, '')
  const sections = clean
    .split(/^## /m)
    .slice(1)
    .map((s) => {
      const [title, ...rest] = s.split('\n')
      return { title: title.trim(), body: rest.join('\n').trim() }
    })
  const problems = []
  for (let n = 1; n <= QUESTIONS; n++) {
    const section = sections.find((s) => s.title.startsWith(`${n}.`))
    if (!section) problems.push(`question ${n} is missing`)
    else if (section.body.length < 40) problems.push(`question ${n} is not answered`)
  }
  const own = sections.find((s) => /^In my own words/i.test(s.title))
  if (!own || own.body.length < 40) problems.push('"In my own words" is empty; only Joshua writes it')
  return problems
}

/** EVID-1 */
export function evidence(ctx) {
  const file = 'docs/capstones/matrix.json'
  if (!has(ctx, file)) return []
  const found = []
  const seen = new Set()
  for (const row of readJson(path.join(ctx.root, file)).criteria) {
    const add = (message) => found.push({ rule: 'EVID-1', file, line: 1, message: `${row.id}: ${message}` })
    if (seen.has(row.id)) add('appears twice')
    seen.add(row.id)
    if (!['planned', 'in-progress', 'verified', 'accepted', 'out-of-scope'].includes(row.status))
      add(`unknown status "${row.status}"`)
    if (!['verified', 'accepted'].includes(row.status)) continue
    if (!row.commit || !git(ctx.root, ['cat-file', '-t', row.commit])) add('needs a commit that exists')
    const link = row.proof ?? ''
    if (!/^https:\/\//.test(link) && !(link && has(ctx, link.split('#')[0])))
      add('needs a proof link or an existing file')
    if (row.status === 'accepted' && !row.reviewer) add('is accepted with no reviewer named')
  }
  return found
}
