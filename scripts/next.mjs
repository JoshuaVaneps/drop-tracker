// Runs Next on this folder's port. $WEB_PORT in a package script does not expand on every shell.
import { spawn } from 'node:child_process'

const port = process.env.WEB_PORT
if (!port) throw new Error('WEB_PORT is not set. Use pnpm dev, or node scripts/with-ports.mjs <command>.')
const child = spawn(`next ${process.argv[2]} -H 127.0.0.1 -p ${port}`, { shell: true, stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 1))
