// Shared helpers for the checks and hooks. Plain Node with no packages, so it runs before any install.
// Must work on Node 20 and later: hooks run with whatever `node` is on the PATH.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const methodDir = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(methodDir, '..')

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
export const loadRules = () => readJson(path.join(methodDir, 'rules.json'))
export const slash = (p) => p.replaceAll('\\', '/')

/**
 * The environment for a git command that must act on the folder it is given. Inside a git hook, git sets GIT_DIR, and a
 * command that inherits it works on the repo being pushed instead, wherever it is started.
 */
export function gitEnv() {
  const env = { ...process.env }
  delete env.GIT_DIR
  delete env.GIT_WORK_TREE
  return env
}

/** Runs git and returns trimmed output, or `fallback` when git refuses. */
export function git(root, args, fallback = '') {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      env: gitEnv(),
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    }).trimEnd()
  } catch {
    return fallback
  }
}

const cache = new Map()

/** Supports **, *, ? and {a,b}: all the patterns rules.json uses. */
export function globToRegExp(glob) {
  if (cache.has(glob)) return cache.get(glob)
  let out = ''
  let depth = 0
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      i++
      if (glob[i + 1] === '/') {
        i++
        out += '(?:.*/)?'
      } else out += '.*'
    } else if (c === '*') out += '[^/]*'
    else if (c === '?') out += '[^/]'
    else if (c === '{') {
      depth++
      out += '(?:'
    } else if (c === '}') {
      depth--
      out += ')'
    } else if (c === ',' && depth > 0) out += '|'
    else out += c.replace(/[.+^$()|[\]\\]/g, '\\$&')
  }
  const re = new RegExp(`^${out}$`)
  cache.set(glob, re)
  return re
}

export const matches = (file, globs = []) => globs.some((g) => globToRegExp(g).test(file))

/** Tracked and new files, without ignored ones, as forward-slash paths. */
export function listFiles(root) {
  const out = git(root, ['ls-files', '-co', '--exclude-standard', '-z'])
  return [...new Set(out.split('\0').filter(Boolean))].filter((f) => fs.existsSync(path.join(root, f)))
}

/** The commit a branch is compared with, or null on main and before the first push. */
export function baseRef(root, wanted) {
  for (const ref of wanted ? [wanted] : ['origin/main', 'main']) {
    if (!git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) continue
    const base = git(root, ['merge-base', ref, 'HEAD'])
    if (base) return base
  }
  return null
}

/** Files changed since the base, including uncommitted and new ones. */
export function changedFiles(root, base) {
  if (!base) return []
  const lists = [
    git(root, ['diff', '--name-only', '-z', base]),
    git(root, ['ls-files', '-o', '--exclude-standard', '-z']),
  ]
  return [...new Set(lists.flatMap((l) => l.split('\0')).filter(Boolean))]
}

export const currentBranch = (root) =>
  process.env.GITHUB_HEAD_REF || git(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || ''

const WORK_ID = /\bP(\d{1,2})(?:-(\d{2}))?\b/
/** `feat/P2-01-schema` gives `P2-01`; a branch without an id gives null. */
export function workId(text) {
  const m = WORK_ID.exec(text ?? '')
  return m ? m[0] : null
}
export const workIds = (text) => [...new Set((text ?? '').match(new RegExp(WORK_ID, 'g')) ?? [])]

/** Removes comments but keeps line numbers and strings, so a rule named in a comment is not a violation. */
export function stripComments(source) {
  return source.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|(?<![:\\])\/\/[^\n]*/g,
    (all, string) => string ?? all.replace(/[^\n]/g, ' '),
  )
}

export const lineOf = (text, index) => text.slice(0, index).split('\n').length

export const isCode = (file) => /\.(ts|tsx|mts|mjs|js|jsx)$/.test(file)
export const isTest = (file) => /\.(test|spec)\.(ts|tsx|mjs)$/.test(file)
