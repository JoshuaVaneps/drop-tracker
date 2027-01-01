// Copies skills and reviewers from method/ to where each tool looks for them.
//   node method/sync.mjs           writes the copies
//   node method/sync.mjs --check   fails if a copy has drifted
// Copies, not links: links are unreliable on Windows.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { repoRoot } from './lib.mjs'

const OUTPUTS = ['.claude/skills', '.claude/agents', '.agents/skills', '.codex/agents']
const NOTE = 'Generated from method/ by method/sync.mjs. Edit the source, not this copy.'

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full).replaceAll('\\', '/')]
  })
}

function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replaceAll('\r\n', '\n'))
  if (!m) throw new Error('a skill or reviewer needs frontmatter')
  const fields = Object.fromEntries(
    m[1].split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]),
  )
  return { head: m[1], fields, body: m[2].trim() }
}

/** Every generated file and its content. */
export function expected(root) {
  const out = new Map()
  const skills = path.join(root, 'method/skills')
  for (const file of walk(skills)) {
    let text = fs.readFileSync(path.join(skills, file), 'utf8').replaceAll('\r\n', '\n')
    if (file.endsWith('SKILL.md')) {
      const { head, body } = frontmatter(text)
      text = `---\n${head}\n---\n<!-- ${NOTE} -->\n\n${body}\n`
    }
    out.set(`.claude/skills/${file}`, text)
    out.set(`.agents/skills/${file}`, text)
  }
  const agents = path.join(root, 'method/agents')
  for (const file of walk(agents).filter((f) => f.endsWith('.md'))) {
    const { fields, body } = frontmatter(fs.readFileSync(path.join(agents, file), 'utf8'))
    if (body.includes("'''")) throw new Error(`${file}: ''' would end the Codex copy early`)
    out.set(
      `.claude/agents/${file}`,
      `---\nname: ${fields.name}\ndescription: ${fields.description}\ntools: ${fields.tools}\n---\n<!-- ${NOTE} -->\n\n${body}\n`,
    )
    out.set(
      `.codex/agents/${file.replace(/\.md$/, '.toml')}`,
      `# ${NOTE}\nname = ${JSON.stringify(fields.name)}\ndescription = ${JSON.stringify(fields.description)}\nsandbox_mode = "read-only"\ndeveloper_instructions = '''\n${body}\n'''\n`,
    )
  }
  return out
}

/** Generated files that are missing, edited by hand, or left over. */
export function drift(root) {
  const want = expected(root)
  const actual = OUTPUTS.flatMap((dir) => walk(path.join(root, dir)).map((f) => `${dir}/${f}`))
  const wrong = [...want].filter(([file, text]) => {
    const full = path.join(root, file)
    return !fs.existsSync(full) || fs.readFileSync(full, 'utf8').replaceAll('\r\n', '\n') !== text
  })
  return [...wrong.map(([file]) => file), ...actual.filter((f) => !want.has(f))]
}

function write(root) {
  const want = expected(root)
  for (const file of drift(root)) {
    const full = path.join(root, file)
    if (!want.has(file)) fs.rmSync(full)
    else {
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, want.get(file))
    }
    console.log(`${want.has(file) ? 'wrote' : 'removed'} ${file}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    const wrong = drift(repoRoot)
    if (wrong.length) console.error(`Out of date: ${wrong.join(', ')}\nRun node method/sync.mjs`)
    process.exit(wrong.length ? 1 : 0)
  }
  write(repoRoot)
}
