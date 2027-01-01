// Claude Code adapter: turns its hook input into the shared event shape. Nothing is decided here.
import { runHook } from '../run.mjs'

const EDIT = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']

export function normalize(input) {
  const t = input.tool_input ?? {}
  if (['Bash', 'PowerShell'].includes(input.tool_name)) return { kind: 'shell', command: t.command }
  if (EDIT.includes(input.tool_name)) {
    const content = [t.content, t.new_string, t.new_source, ...(t.edits ?? []).map((e) => e.new_string)]
      .filter(Boolean)
      .join('\n')
    return { kind: 'edit', files: [t.file_path ?? t.notebook_path].filter(Boolean), content }
  }
  if (input.tool_name === 'Read') return { kind: 'read', files: [t.file_path].filter(Boolean) }
  return { kind: 'other', prompt: input.prompt }
}

await runHook(import.meta.url, normalize)
