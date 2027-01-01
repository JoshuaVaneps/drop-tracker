// Advisory hooks: put the right rule, status and brief in front of an agent at the right moment. Shared by every tool.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { currentBranch, git, loadRules, matches, workId, workIds } from '../lib.mjs'
import { repoPath } from './protect.mjs'

/** Remembers what a session has already been shown, so nothing is repeated. */
function firstTime(event, keys) {
  const dir = path.join(os.tmpdir(), 'drop-tracker-hooks')
  const file = path.join(dir, `${String(event.session || 'none').replace(/[^\w-]/g, '')}.json`)
  let seen = []
  try {
    seen = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    // first event of the session
  }
  const fresh = keys.filter((k) => !seen.includes(k))
  if (fresh.length) {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(file, JSON.stringify([...seen, ...fresh]))
  }
  return fresh
}

export function ruleText(rule) {
  return [
    `${rule.id} ${rule.title} (enforced by ${rule.enforced})`,
    `Why: ${rule.why}`,
    `How: ${rule.fix}`,
    rule.do && `Do: ${rule.do}`,
    rule.dont && `Don't: ${rule.dont}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** The rules covering the files an event touches, each once per session. */
export function rulesContext(event) {
  const named =
    event.kind === 'shell'
      ? (event.command ?? '')
          .split(/[\s"'=<>|;&()]+/)
          .filter((t) => t.includes('/') || t.includes('\\') || t.includes('.'))
      : event.files
  const files = named.map((f) => repoPath(event.root, event.cwd, f))
  const rules = loadRules().rules.filter((r) => files.some((f) => matches(f, r.paths)))
  const fresh = firstTime(
    event,
    rules.map((r) => r.id),
  )
  if (!fresh.length) return null
  return `Rules covering ${[...new Set(files)].slice(0, 3).join(', ')}:\n\n${rules
    .filter((r) => fresh.includes(r.id))
    .map(ruleText)
    .join('\n\n')}`
}

const readIf = (root, file) =>
  fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), 'utf8').trim() : null

function brief(root, id) {
  for (const dir of [`work/${id}`, `work/archive/${id}`]) {
    const text = readIf(root, `${dir}/brief.md`)
    if (text)
      return `Brief for ${id} (${dir}/brief.md${dir.includes('archive') ? ', archived: ask whether it reopened' : ''}):\n${text}`
  }
  return null
}

/** Status and the branch's brief when a session starts. */
export function startContext(event) {
  const { root } = event
  const branch = currentBranch(root)
  const id = workId(branch)
  const dirty = git(root, ['status', '--porcelain']).split('\n').filter(Boolean).length
  const text = id && brief(root, id)
  if (text) firstTime(event, [`brief:${id}`])
  return [
    `Branch: ${branch || 'none'}${id ? ` (work item ${id})` : ''}. Uncommitted files: ${dirty}.`,
    branch === 'main' && 'Work happens on a branch named type/ID-name, such as feat/P2-01-schema.',
    readIf(root, 'work/STATUS.md'),
    text ?? (id && `There is no work/${id}/brief.md yet.`),
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** The brief of any work item a message names. */
export function promptContext(event) {
  const ids = workIds(event.prompt).filter((id) => brief(event.root, id))
  const fresh = firstTime(
    event,
    ids.map((id) => `brief:${id}`),
  ).map((k) => k.slice(6))
  return fresh.length
    ? fresh
        .slice(0, 2)
        .map((id) => brief(event.root, id))
        .join('\n\n')
    : null
}
