// Runs a command with this folder's ports and local addresses: node scripts/with-ports.mjs <command>
import { spawn } from 'node:child_process'
import { localEnv, root } from './ports.mjs'

const command = process.argv.slice(2).join(' ')
const child = spawn(command, {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  env: { ...process.env, ...localEnv() },
})
child.on('exit', (code) => process.exit(code ?? 1))
