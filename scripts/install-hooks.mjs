// Runs after pnpm install: switches on the git hooks. Does nothing outside a git checkout, such as in an image build.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const inside = spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root })
if (inside.status === 0)
  spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: root, stdio: 'inherit' })
