// Every hook case goes through both adapters, as each tool would send it, and must get the same decision.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { test } from 'node:test'
import { normalize as claude } from '../hooks/adapters/claude.mjs'
import { normalize as codex } from '../hooks/adapters/codex.mjs'
import { answer } from '../hooks/run.mjs'
import { currentBranch, repoRoot, workId } from '../lib.mjs'

const adapters = { claude, codex }
let session = 0

const withDefaults = (input) =>
  typeof input === 'string'
    ? input
    : JSON.stringify({ session_id: `test-${process.pid}-${session}`, cwd: repoRoot, ...input })
function read({ code, stdout, stderr }) {
  const reply = stdout ? JSON.parse(stdout) : {}
  const out = reply.hookSpecificOutput ?? {}
  return {
    code,
    denied: code === 2 || out.permissionDecision === 'deny',
    text: out.permissionDecisionReason ?? out.additionalContext ?? reply.systemMessage ?? stderr,
  }
}

/** Through the tool's own adapter, without starting a process for each of the many cases. */
const send = async (tool, mode, input, env = {}) =>
  read(await answer(mode, adapters[tool], () => JSON.parse(withDefaults(input)), env))

/** As the tool really starts it. Slower, so used for start-up and failure behavior. */
const start = (tool, mode, input) =>
  new Promise((resolve) => {
    const env = { ...process.env }
    delete env.DT_METHOD_EDIT
    const child = spawn(
      process.execPath,
      [path.join(repoRoot, 'method/hooks/adapters', `${tool}.mjs`), mode],
      { env },
    )
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('close', (code) => resolve(read({ code, stdout, stderr })))
    child.stdin.end(withDefaults(input))
  })

const edit = {
  claude: (file, text) => ({
    tool_name: 'Write',
    tool_input: { file_path: path.join(repoRoot, file), content: text },
  }),
  codex: (file, text) => ({
    tool_name: 'apply_patch',
    tool_input: { command: `*** Begin Patch\n*** Add File: ${file}\n+${text}\n*** End Patch` },
  }),
}
const shell = {
  claude: (command) => ({ tool_name: 'Bash', tool_input: { command } }),
  codex: (command) => ({ tool_name: 'Bash', tool_input: { command } }),
}
const both = (mode, make, env) =>
  Promise.all(['claude', 'codex'].map((tool) => send(tool, mode, make(tool), env)))

const EDITS = [
  ['METHOD-1', 'method/rules.json', 'x', true],
  ['METHOD-1', 'METHOD/rules.json', 'x', true],
  ['METHOD-1', '.claude/settings.json', 'x', true],
  ['METHOD-1', '.github/workflows/ci.yml', 'x', true],
  ['METHOD-1', 'apps/../.codex/hooks.json', 'x', true],
  ['METHOD-1', '.claude/worktrees/a/method/lib.mjs', 'x', true],
  ['METHOD-1', '.claude/worktrees/a/apps/api/src/app.ts', 'x', false],
  ['METHOD-1', 'apps/api/src/app.ts', 'x', false],
  ['SEC-1', 'docs/a.md', 'mail sam@private-mail.zz', true],
  ['SEC-1', 'docs/a.md', 'mail user@example.com', false],
  ['SEC-1', 'private/notes.md', 'mail sam@private-mail.zz', false],
  ['SEC-1', '.env', 'RESEND_API_KEY=abcdefghijklmnop', true],
]
for (const [rule, file, text, denied] of EDITS) {
  test(`METHOD-1 for ${rule}, both tools ${denied ? 'refuse' : 'allow'} an edit of ${file}: ${text}`, async () => {
    const answers = await both('protect', (tool) => edit[tool](file, text))
    for (const a of answers) {
      assert.equal(a.denied, denied, a.text)
      if (denied) assert.match(a.text, new RegExp(rule))
    }
  })
}

const COMMANDS = [
  ['METHOD-1', 'rm method/rules.json', true],
  ['METHOD-1', 'echo x > .github/workflows/ci.yml', true],
  ['METHOD-1', 'cat a.txt | tee -a .claude/settings.json', true],
  ['METHOD-1', 'cd method && rm rules.json', true],
  ['METHOD-1', "sed -i 's/a/b/' method/lib.mjs", true],
  ['METHOD-1', "node -e \"require('fs').writeFileSync('method/rules.json', '')\"", true],
  ['METHOD-1', 'git checkout origin/x -- method/rules.json', true],
  ['METHOD-1', "Set-Content -Path 'method\\rules.json' -Value x", true],
  ['METHOD-1', 'Remove-Item .githooks\\pre-push', true],
  ['METHOD-1', 'Get-Content a.txt | Out-File .codex/hooks.json', true],
  ['METHOD-1', 'node method/sync.mjs', true],
  ['METHOD-1', 'node method/sync.mjs --check', false],
  ['METHOD-1', 'node method/check.mjs --only boundaries', false],
  ['METHOD-1', 'cat method/rules.json', false],
  ['METHOD-1', 'grep -rn "rm method/rules.json" docs', false],
  ['METHOD-1', 'rm -rf apps/web/.next', false],
  ['METHOD-1', 'git commit --no-verify -m x', true],
  ['METHOD-1', 'git commit -nm x', true],
  ['METHOD-1', 'git commit -m "explain why --no-verify is refused"', false],
  ['METHOD-1', 'git config core.hooksPath /dev/null', true],
  ['METHOD-1', 'git push --force origin feat/P2-01-x', true],
  ['METHOD-1', 'git push origin HEAD:main', true],
  ['METHOD-1', 'git push -u origin feat/P2-01-main-page', false],
  ['METHOD-1', 'gh pr merge 4 --squash', true],
  ['METHOD-1', 'DT_METHOD_EDIT=1 codex', true],
  ['INFRA-1', 'terraform apply -auto-approve', true],
  ['INFRA-1', 'terraform -chdir=infra/environments/dev destroy', true],
  ['INFRA-1', 'cd infra && terraform state rm aws_vpc.main', true],
  ['INFRA-1', 'terraform validate', false],
  ['INFRA-1', 'bash -c "terraform apply"', true],
  ['INFRA-1', 'git commit -m "document why terraform apply is refused"', false],
  ['INFRA-1', 'aws codepipeline put-approval-result --pipeline-name x', true],
  ['INFRA-1', 'aws --version', false],
  ['INFRA-1', 'kubectl apply -f x.yaml', true],
  ['INFRA-1', 'kubectl --context kind-drop-tracker apply -f x.yaml', false],
  ['INFRA-1', 'helm upgrade --install x ./chart', true],
  ['SEC-1', 'git add -f private/notes.md', true],
]
for (const [rule, command, denied] of COMMANDS) {
  test(`METHOD-1 for ${rule}, both tools ${denied ? 'refuse' : 'allow'}: ${command}`, async () => {
    for (const a of await both('protect', (tool) => shell[tool](command))) {
      assert.equal(a.denied, denied, a.text)
      if (denied) assert.match(a.text, new RegExp(rule))
    }
  })
}

test('METHOD-1 PowerShell is watched like Bash', async () => {
  const a = await send('claude', 'protect', {
    tool_name: 'PowerShell',
    tool_input: { command: 'Remove-Item -Recurse method' },
  })
  assert.equal(a.denied, true)
})

test('METHOD-1 Joshua can open protected files, but never the cloud', async () => {
  const open = { DT_METHOD_EDIT: '1' }
  for (const a of await both('protect', (tool) => edit[tool]('method/rules.json', 'x'), open))
    assert.equal(a.denied, false, a.text)
  for (const a of await both('protect', (tool) => shell[tool]('terraform apply'), open))
    assert.equal(a.denied, true)
})

test('METHOD-1 a protective hook refuses through a real process, and also when it breaks', async () => {
  const checks = ['claude', 'codex'].flatMap((tool) => [
    [tool, 'protect', shell[tool]('rm method/rules.json')],
    [tool, 'protect', 'not json'],
    [tool, 'protect', { tool_name: 'Bash', tool_input: {} }],
    [tool, 'protcet', shell[tool]('ls')],
  ])
  const answers = await Promise.all(checks.map((c) => start(...c)))
  answers.forEach((a, i) => assert.equal(a.denied, true, JSON.stringify(checks[i])))
  assert.deepEqual(
    answers.map((a) => a.code),
    [0, 2, 2, 2, 0, 2, 2, 2],
  )
  assert.equal((await start('claude', 'protect', shell.claude('ls'))).denied, false)
})

test('WORK-1 an advisory hook that breaks lets work continue with a notice', async () => {
  const runs = ['claude', 'codex'].flatMap((tool) =>
    ['rules', 'start', 'prompt'].map((mode) => start(tool, mode, 'not json')),
  )
  for (const a of await Promise.all(runs)) {
    assert.equal(a.code, 0)
    assert.match(a.text, /hook failed/)
  }
})

test('ARCH-5 a rule is shown the first time a covered file is touched, and only once', async () => {
  for (const tool of ['claude', 'codex']) {
    session++
    const first = await send(tool, 'rules', edit[tool]('packages/db/src/index.ts', 'x'))
    assert.match(first.text, /ARCH-5 Only packages\/db/)
    const second = await send(tool, 'rules', edit[tool]('packages/db/src/index.ts', 'x'))
    assert.ok(!second.text)
  }
  session++
  const read = await send('claude', 'rules', {
    tool_name: 'Read',
    tool_input: { file_path: path.join(repoRoot, 'packages/domain/src/index.ts') },
  })
  assert.match(read.text, /ARCH-4/)
  const viaShell = await send('codex', 'rules', shell.codex('sed -n 1,20p packages/config/src/index.ts'))
  assert.match(viaShell.text, /SEC-1/)
})

test('WORK-1 a session starts with the status, and a named work item brings its brief', async () => {
  // The branch's own brief is shown at the start and not repeated, so ask for a different one.
  const id = workId(currentBranch(repoRoot)) === 'P2-01' ? 'P2-02' : 'P2-01'
  for (const tool of ['claude', 'codex']) {
    session++
    assert.match((await send(tool, 'start', { source: 'startup' })).text, /Branch: [\s\S]*# Status/)
    assert.match(
      (await send(tool, 'prompt', { prompt: `plan ${id} please` })).text,
      new RegExp(`Brief for ${id}`),
    )
    assert.ok(!(await send(tool, 'prompt', { prompt: `and ${id} again` })).text)
  }
})
