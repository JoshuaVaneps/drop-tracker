import { accept, cleanText, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'
import { Parser } from 'htmlparser2'

/** One element of a page. Text is between the elements, in order. */
export interface Tag {
  name: string
  attributes: Readonly<Record<string, string>>
  content: (Tag | string)[]
}

const CHUNK = 16_384
/** Also keeps the functions below from running out of stack. */
const MAX_DEPTH = 400
const MAX_TAGS = 100_000

/** The elements of a page. Nothing is run and nothing is loaded. */
export function readTree(html: string): Result<Tag> {
  const root: Tag = { name: '', attributes: {}, content: [] }
  const open = [root]
  let tags = 0
  let problem: string | undefined
  const parser = new Parser(
    {
      onopentag(name, attributes) {
        if (++tags > MAX_TAGS) problem ??= 'has too many elements'
        if (open.length > MAX_DEPTH) problem ??= 'has too many elements inside each other'
        if (problem !== undefined) return
        const tag: Tag = { name, attributes, content: [] }
        open.at(-1)?.content.push(tag)
        open.push(tag)
      },
      ontext(text) {
        open.at(-1)?.content.push(text)
      },
      onclosetag() {
        open.pop()
      },
    },
    { decodeEntities: true },
  )
  // In pieces, so that a page built to be slow is stopped early.
  for (let at = 0; at < html.length; at += CHUNK) {
    parser.write(html.slice(at, at + CHUNK))
    if (problem !== undefined) return refuse(problem)
  }
  parser.end()
  return accept(root)
}

const isTag = (one: Tag | string): one is Tag => typeof one !== 'string'

/**
 * The elements with this name inside another, in the order of the page. It does not look inside one that it found: else a small page of
 * elements inside each other would be read again and again.
 */
export function findAll(tag: Tag, name: string): Tag[] {
  const found: Tag[] = []
  const search = (one: Tag) => {
    for (const inside of one.content.filter(isTag)) {
      if (inside.name === name) found.push(inside)
      else search(inside)
    }
  }
  search(tag)
  return found
}

const rawText = (tag: Tag): string => tag.content.map((one) => (isTag(one) ? rawText(one) : one)).join('')
export const textOf = (tag: Tag | undefined): string => (tag ? cleanText(rawText(tag)) : '')
