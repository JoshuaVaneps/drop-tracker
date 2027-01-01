// What the readers make of the real mails in private/mail/. Local only: private/ is never committed, and nothing is requested.
// Prints names and dates from the mails, so do not paste its output anywhere public. Needs `pnpm exec tsc -b` first.
// Usage: node scripts/read-samples.mjs
import fs from 'node:fs'
import { checkSender, mailReaders, readAnnouncements, readMessage } from '../dist/index.js'

const folder = new URL('../../../private/mail/', import.meta.url)

/** The headers in order, as Gmail's API would list them. */
function headersOf(raw) {
  const head = raw
    .toString('latin1')
    .split(/\r?\n\r?\n/, 1)[0]
    .replace(/\r?\n[ \t]+/g, ' ')
  return head.split(/\r?\n/).map((line) => {
    const at = line.indexOf(':')
    return { name: line.slice(0, at), value: line.slice(at + 1).trim() }
  })
}

for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.eml'))) {
  const reader = mailReaders.find(({ retailer }) => file.startsWith(retailer))
  if (!reader) {
    console.log(`${file}: the name must start with a retailer`)
    continue
  }
  const raw = fs.readFileSync(new URL(file, folder))
  const headers = headersOf(raw)
  const sender = checkSender(headers, reader.senders)
  const date = headers.find(({ name }) => name.toLowerCase() === 'date')?.value
  const message = await readMessage(raw)
  const result = message.ok ? readAnnouncements(message.value, reader, new Date(date), new Date()) : message
  console.log(`\n${file}\n  sender: ${sender.ok ? 'proven' : sender.reason}`)
  if (!result.ok) console.log(`  refused: ${result.reason}`)
  else if (result.value.items.length === 0) console.log(`  announces nothing ${result.value.warnings.join()}`)
  else
    for (const item of result.value.items)
      console.log(`  ${JSON.stringify({ ...item, retailer: undefined, announcedAt: undefined })}`)
}
