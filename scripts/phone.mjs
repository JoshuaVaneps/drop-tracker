// Lets the Claude app on a phone control Claude Code on this PC. See docs/phone.md.
import { spawn } from 'node:child_process'
import { root } from './ports.mjs'

const env = { ...process.env }
delete env.DT_METHOD_EDIT // Rules and CI are never changed from a phone session.
console.log(
  'Press the spacebar for a QR code, or open the Code tab in the Claude app. Keep this window open.',
)
const child = spawn('claude remote-control --name "Drop Tracker" --spawn worktree', {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  env,
})
child.on('exit', (code) => process.exit(code ?? 1))
