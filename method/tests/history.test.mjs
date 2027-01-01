// The checks that read git history, against real repos. Starting git can take a second on Windows, so cases share repos.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { context, runChecks } from '../check.mjs'
import { isPrivateIdentity } from '../checks/work.mjs'
import { gitEnv } from '../lib.mjs'

// As in a git hook, where this points at the repo being pushed. Any git command that used it would fail here.
process.env.GIT_DIR = path.join(os.tmpdir(), 'dt-no-such-repo')

const made = []
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })))

const DIR = 'packages/db/prisma/migrations'

/** One commit on main, then one on a branch. A null file is deleted. */
function repo(before, changes, message) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-history-'))
  made.push(root)
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Sam Example',
        '-c',
        'user.email=sam@example.com',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.autocrlf=false',
        ...args,
      ],
      { cwd: root, stdio: 'pipe', env: gitEnv() },
    )
  const put = (set) => {
    for (const [name, content] of Object.entries(set)) {
      const file = path.join(root, name)
      if (content === null) fs.rmSync(file)
      else {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, content)
      }
    }
    git('add', '-A')
  }
  git('init', '-q', '-b', 'main')
  put(before)
  git('commit', '-qm', 'start')
  git('checkout', '-qb', 'feat/P2-01-x')
  put(changes)
  git('commit', '-qm', message)
  return root
}

test('DATA-3, METHOD-1, EVID-1 a branch is compared with where it left main', () => {
  const root = repo(
    { 'README.md': 'x', [`${DIR}/1/migration.sql`]: 'a', [`${DIR}/2/migration.sql`]: 'a' },
    {
      [`${DIR}/1/migration.sql`]: 'edited',
      [`${DIR}/2/migration.sql`]: null,
      [`${DIR}/3/migration.sql`]: 'new',
      'method/rules.json': '{}',
      'docs/capstones/matrix.json': JSON.stringify({
        criteria: [
          { id: 'A', status: 'verified' },
          { id: 'B', status: 'verified', commit: 'HEAD', proof: 'nowhere.md' },
          { id: 'C', status: 'verified', commit: 'HEAD', proof: 'README.md#top' },
          { id: 'D', status: 'accepted', commit: 'HEAD', proof: 'README.md' },
          { id: 'E', status: 'planned' },
        ],
      }),
    },
    'work\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
  )
  const ctx = context(root)
  const found = (check) =>
    runChecks(ctx, [check])
      .map((f) => `${f.rule} ${f.file} ${f.message}`)
      .sort()

  assert.deepEqual(
    found('migrations').map((f) => f.split(' ')[1]),
    [`${DIR}/1/migration.sql`, `${DIR}/2/migration.sql`],
  )
  assert.match(found('separation')[0], /METHOD-1 method\/rules\.json/)
  assert.deepEqual(
    found('evidence').map((f) => f.replace(/.*matrix\.json /, '')),
    [
      'A: needs a commit that exists',
      'A: needs a proof link or an existing file',
      'B: needs a proof link or an existing file',
      'D: is accepted with no reviewer named',
    ],
  )
  assert.match(found('authors')[0], /AUTHOR-1 commit \w+ credit line/)
})

test('AUTHOR-1 an ordinary commit passes, and pull request text is checked too', () => {
  const root = repo({ a: '1' }, { a: '2' }, 'P2-01: add the Codex hook adapter')
  const ctx = context(root)
  assert.deepEqual(runChecks(ctx, ['authors']), [])
  process.env.PR_BODY = 'Generated with [Claude Code]'
  assert.equal(runChecks(ctx, ['authors'])[0].file, 'pull request')
  delete process.env.PR_BODY
})

test('SEC-1 a commit may carry only a public email address', () => {
  assert.equal(isPrivateIdentity('Sam <sam@private-mail.zz>'), true)
  assert.equal(isPrivateIdentity('Sam <1+sam@users.noreply.github.com>'), false)
  assert.equal(isPrivateIdentity('GitHub <noreply@github.com>'), false)
})
