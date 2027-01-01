// Protective hook: decides whether an action is refused. Shared by every tool.
// A guard rail, not a wall: a shell command can be written in ways no pattern sees. CI judges the result
// with main's copy of the checks, and AWS holds the approval for anything that costs money.
import path from 'node:path'
import { privateDetails } from '../checks/code.mjs'
import { git, loadRules, matches, slash } from '../lib.mjs'

const OPEN = 'DT_METHOD_EDIT'
const MIGRATIONS = 'packages/db/prisma/migrations/'

/** A path as the repo sees it: forward slashes, relative to the root, worktree prefix removed. */
export function repoPath(root, cwd, file) {
  let p = file.replace(/^['"]|['"]$/g, '')
  if (process.platform === 'win32') p = p.replace(/^\/([a-zA-Z])\//, (_, d) => `${d.toUpperCase()}:/`)
  const rel = slash(path.relative(root, path.resolve(cwd, p)))
  return rel.replace(/^\.claude\/worktrees\/[^/]+\//, '')
}

function mergedMigration(root, file) {
  if (!file.startsWith(MIGRATIONS)) return false
  return ['origin/main', 'main'].some((ref) => git(root, ['ls-tree', '--name-only', ref, '--', file]) !== '')
}

function fileRefusal(event, file) {
  const { root } = event
  const rel = repoPath(root, event.cwd, file)
  if (mergedMigration(root, rel))
    return `DATA-3: ${rel} is a merged migration. Write a new migration that corrects it.`
  const open = event.env[OPEN] === '1'
  // On a case-insensitive disk, METHOD/rules.json is method/rules.json.
  if (
    !open &&
    matches(rel.toLowerCase(), [
      ...loadRules().protected,
      'method',
      '.claude',
      '.codex',
      '.agents',
      '.githooks',
      '.github',
    ])
  ) {
    return `METHOD-1: ${rel} is protected. Rules, checks, hooks, skills and CI change only in a session Joshua opens for it. Say what should change and why, or record it with the ask skill.`
  }
  if (
    /(^|\/)\.env$/.test(rel) &&
    event.content &&
    /(?:_KEY|_SECRET|_TOKEN)\s*=\s*\S{12,}/.test(event.content)
  ) {
    return 'SEC-1: real keys are typed in by Joshua, not written by an agent.'
  }
  return null
}

// ---------- shell commands ----------
const CLOUD = [
  [
    /\b(?:terraform|tofu)\b(?:\s+-\S+)*\s+(?:apply|destroy|import|taint|untaint|force-unlock|state\s+(?:rm|mv|push|replace-provider))\b/,
    'terraform changes run only in the approved AWS pipeline',
  ],
  [
    /(?:^|[\s;&|(])aws(?:\.exe)?\s+(?!--version\b|help\b)/,
    'agents hold no AWS access, and AWS approvals are Joshua’s',
  ],
  [
    /\b(?:eksctl|cdk)\s+(?:create|delete|deploy|destroy|upgrade|scale)\b/,
    'cloud changes go through Terraform',
  ],
]
const LOCAL_CLUSTER = /--(?:kube-)?context[= ]['"]?kind-/
const CLUSTER =
  /\b(?:kubectl\s+(?:.*\s)?(?:apply|create|delete|edit|patch|replace|scale|drain|cordon|rollout|exec|run|set)|helm\s+(?:.*\s)?(?:install|upgrade|uninstall|rollback))\b/
const GUARDS = [
  [
    /\bgit\b.*\s(?:commit|push|merge)\b.*\s--no-verify\b|\bgit\b.*\scommit\b.*\s-[a-mo-zA-Z]*n[a-zA-Z]*(?=\s|$)/,
    'METHOD-1: the git hooks are not skipped. Fix what they report.',
  ],
  [/\bcore\.hooksPath\b/, 'METHOD-1: the git hooks stay switched on.'],
  [
    /\bgit\b.*\spush\b.*(?:\s--force\b(?!-with-lease)|\s-f\b|\s--mirror\b)/,
    'METHOD-1: no force push. Use a new commit.',
  ],
  [
    /\bgit\b.*\spush\b.*\s(?:\S+:)?(?:refs\/heads\/)?main(?=\s|$)/,
    'METHOD-1: main changes only through a pull request that Joshua merges.',
  ],
  [
    /\bgh\s+pr\s+merge\b|\bgh\s+api\b.*(?:\/merge\b|rulesets|branches\/main\/protection)/,
    'METHOD-1: Joshua merges pull requests and owns the repo’s protection.',
  ],
  [
    new RegExp(`\\b${OPEN}\\b`),
    'METHOD-1: only Joshua opens protected files, by starting the session that way.',
  ],
  [
    /\bgit\b.*\sadd\b.*(?:\s-f\b|\s--force\b).*(?:private|\.env)/,
    'SEC-1: private files are never committed; the repo is public.',
  ],
  [/--author[= ]\S*.*(?:claude|codex|openai|anthropic)/i, 'AUTHOR-1: Joshua is the only author.'],
]
const WRITERS =
  /^(?:sudo\s+)?(?:rm|mv|cp|ln|touch|truncate|tee|dd|install|rsync|chmod|mkdir|rmdir|unlink|patch|del|erase|move|copy|ren|rename|robocopy|xcopy|sc|ac|ni|ri|mi|ci|set-content|add-content|out-file|clear-content|new-item|remove-item|move-item|copy-item|rename-item|set-itemproperty|expand-archive|tar|unzip)\b/i
const IN_PLACE = /^(?:sed|perl|ruby|gawk|awk)\b.*\s-(?:-in-place|[a-z]*i)\b/i
const INLINE_CODE =
  /^(?:node|python3?|py|deno|bun|ruby|perl|pwsh|powershell)\b.*\s-(?:-eval|-print|e|p|c|pe|command)\b|\[(?:System\.)?IO\.File\]::(?:Write|Append|Delete|Move|Copy)/i
const GIT_WRITES =
  /^git\b(?:\s+-\S+(?:\s+\S+)?)*\s+(?:checkout|restore|rm|mv|apply|am|clean|stash|update-index)\b/
const SYNC = /\bmethod\/sync\.mjs\b(?!.*--check)/

/** Hides quoted prose, such as a commit message, but keeps quoted paths and code passed to a shell. */
function maskProse(command) {
  const noHeredoc = command.replace(
    /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g,
    (_, q, tag, rest) => `<<${tag}${rest}`,
  )
  return noHeredoc.replace(/(\S+\s+)?("(?:\\.|[^"\\])*"|'[^']*')/g, (all, before = '', quoted) => {
    const inner = quoted.slice(1, -1)
    if (
      /^-(?:c|lc|e|p|pe|command|-eval|-print|encodedcommand)$/i.test(before.trim()) ||
      /^(?:eval|iex|invoke-expression)$/i.test(before.trim())
    )
      return `${before}${inner}`
    return /\s/.test(inner) ? `${before}_` : `${before}${inner}`
  })
}

const segments = (command) =>
  command
    .split(/\|\||&&|[;|\n&](?![>&])/)
    .map((s) => s.trim())
    .filter(Boolean)

function shellRefusal(event) {
  const raw = event.command
  const text = maskProse(raw)
  for (const [re, why] of CLOUD) if (re.test(text)) return `INFRA-1: ${why}. See docs/infra-approval.md.`
  if (CLUSTER.test(text) && !LOCAL_CLUSTER.test(text))
    return 'INFRA-1: name a local kind cluster with --context kind-... (kubectl) or --kube-context kind-... (helm). Other clusters change only through the pipeline.'
  for (const [re, why] of GUARDS) if (re.test(text)) return why
  if (event.env[OPEN] !== '1' && SYNC.test(slash(text)))
    return 'METHOD-1: sync.mjs writes protected files. Joshua runs it, or opens the session for method changes.'

  let cwd = event.cwd
  for (const original of segments(text)) {
    const segment = original.replace(/^(?:\w+=\S*\s+)+/, '')
    const cd = /^(?:cd|pushd|set-location|sl)\s+(\S+)/i.exec(segment)
    if (cd) {
      const target =
        process.platform === 'win32'
          ? cd[1].replace(/^\/([a-zA-Z])\//, (_, d) => `${d.toUpperCase()}:/`)
          : cd[1]
      cwd = path.resolve(cwd, target)
      continue
    }
    const redirects = [...segment.matchAll(/(?:\d|&)?>{1,2}\s*([^\s&>|;]+)/g)].map((m) => m[1])
    const writes =
      WRITERS.test(segment) ||
      IN_PLACE.test(segment) ||
      INLINE_CODE.test(segment) ||
      GIT_WRITES.test(segment) ||
      /\b(?:xargs|find)\b.*\b(?:rm|mv|cp|sed|delete)\b/.test(segment)
    const targets = writes ? segment.split(/[\s=,()"'`]+/).slice(1) : redirects
    for (const target of targets.filter((t) => t && !t.startsWith('-') && !t.startsWith('$'))) {
      const refusal = fileRefusal({ ...event, cwd, content: '' }, target.replace(/[*?].*$/, ''))
      if (refusal) return refusal
    }
  }
  return null
}

/** Returns the reason to refuse, or null to let the tool's normal permissions decide. */
export function protect(event) {
  if (!event || !['edit', 'shell', 'read', 'other'].includes(event.kind))
    throw new Error('unreadable hook event')
  if (event.kind === 'shell') {
    if (typeof event.command !== 'string') throw new Error('a shell event without a command')
    return shellRefusal(event)
  }
  if (event.kind !== 'edit') return null
  if (!event.files.length) throw new Error('an edit event without a file')
  for (const file of event.files) {
    const refusal = fileRefusal(event, file)
    if (refusal) return refusal
    const rel = repoPath(event.root, event.cwd, file)
    const ignored = rel.startsWith('private/') || rel.startsWith('..') || /(^|\/)\.env$/.test(rel)
    const detail = ignored || rel.startsWith('method/tests/') ? null : privateDetails(event.content ?? '')[0]
    if (detail)
      return `SEC-1: this would put ${detail.what} in ${rel}, and the repo is public. Use private/, or an invented value such as user@example.com.`
  }
  return null
}
