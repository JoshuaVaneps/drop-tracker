// What both adapters share: read the event, decide, answer. An adapter only supplies `normalize`.
//   protect          fails closed: any error refuses the action (exit code 2)
//   rules, start, prompt   fail open: an error prints a notice and work continues
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { repoRoot } from '../lib.mjs'

async function readStdin() {
  let text = ''
  for await (const chunk of process.stdin) text += chunk
  return JSON.parse(text)
}

const say = (name, extra) => ({
  code: 0,
  stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: name, ...extra } }),
})
const silent = { code: 0 }

/** Decides one event and returns what the process should print and its exit code. */
export async function answer(mode, normalize, readInput, env = process.env) {
  const protective = !['rules', 'start', 'prompt'].includes(mode)
  try {
    if (protective && mode !== 'protect') throw new Error(`unknown hook mode "${mode}"`)
    const input = await readInput()
    const event = {
      files: [],
      ...normalize(input),
      env,
      root: repoRoot,
      cwd: path.resolve(input.cwd ?? repoRoot),
      session: input.session_id,
    }
    if (mode === 'protect') {
      const { protect } = await import('./protect.mjs')
      const reason = protect(event)
      return reason
        ? say('PreToolUse', { permissionDecision: 'deny', permissionDecisionReason: reason })
        : silent
    }
    const context = await import('./context.mjs')
    const [name, text] = {
      rules: () => ['PreToolUse', context.rulesContext(event)],
      start: () => ['SessionStart', context.startContext(event)],
      prompt: () => ['UserPromptSubmit', context.promptContext(event)],
    }[mode]()
    return text ? say(name, { additionalContext: text }) : silent
  } catch (error) {
    if (!protective)
      return {
        code: 0,
        stdout: JSON.stringify({
          systemMessage: `The ${mode} hook failed, so its context is missing: ${error.message}`,
        }),
      }
    return {
      code: 2,
      stderr: `Refused: the protective hook could not check this action (${error.message}). Ask Joshua to look at method/hooks.`,
    }
  }
}

/** Runs the hook when an adapter is started by its tool, and does nothing when a test imports it. */
export async function runHook(adapterUrl, normalize) {
  if (!process.argv[1] || adapterUrl !== pathToFileURL(process.argv[1]).href) return
  const { code, stdout, stderr } = await answer(process.argv[2], normalize, readStdin)
  if (stdout) process.stdout.write(stdout)
  if (stderr) process.stderr.write(stderr)
  process.exitCode = code
}
