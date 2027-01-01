// Codex adapter: turns its hook input into the shared event shape. Nothing is decided here.
// Codex sends a patch as text in tool_input.command, so the files and added lines are read out of it.
import { runHook } from '../run.mjs'

export function normalize(input) {
  const t = input.tool_input ?? {}
  if (input.tool_name === 'apply_patch') {
    const patch = t.command ?? t.input ?? t.patch ?? ''
    const files = [...patch.matchAll(/^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/gm)].map((m) =>
      m[1].trim(),
    )
    const content = [...patch.matchAll(/^\+(.*)$/gm)].map((m) => m[1]).join('\n')
    return { kind: 'edit', files, content }
  }
  if (typeof t.command === 'string' || Array.isArray(t.command)) {
    return { kind: 'shell', command: Array.isArray(t.command) ? t.command.join(' ') : t.command }
  }
  if (['Bash', 'shell'].includes(input.tool_name)) return { kind: 'shell', command: undefined }
  return { kind: 'other', prompt: input.prompt }
}

await runHook(import.meta.url, normalize)
