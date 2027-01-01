import { accept, cleanText, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'
import { Parser } from 'htmlparser2'

export interface VisibleText {
  /** One for each block a person sees, with the descriptions of pictures. */
  lines: string[]
  links: string[]
}

const UNSEEN = new Set([
  'script',
  'style',
  'head',
  'title',
  'template',
  'noscript',
  'svg',
  'select',
  'textarea',
])
const INLINE = new Set([
  'a',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'span',
  'font',
  'small',
  'big',
  'sup',
  'sub',
  'img',
])
const HIDING =
  /(?:^|;)(?:display:none|visibility:hidden|opacity:0(?:\.0+)?(?:;|!|$)|max-height:0(?:px)?(?:;|!|$))/
const FONT_SIZE = /(?:^|;)font-size:([\d.]+)/

const CHUNK = 16_384
const MAX_DEPTH = 400
const MAX_TAGS = 30_000
const MAX_LINES = 2_000
export const MAX_LINE = 2_000

interface Element {
  hidden: boolean
  /** Text of size 0. Unlike `hidden`, something inside can be visible again, and pictures always are. */
  tiny: boolean
}

/** What a person sees in an HTML mail. Nothing is fetched, and text that is hidden by its own style is left out. */
export function visibleText(html: string): Result<VisibleText> {
  const lines: string[] = []
  const links: string[] = []
  const open: Element[] = []
  let line = ''
  let tags = 0

  const here = (): Element => open.at(-1) ?? { hidden: false, tiny: false }
  const endLine = () => {
    const text = cleanText(line.slice(0, MAX_LINE * 2)).slice(0, MAX_LINE)
    if (text && text !== lines.at(-1)) lines.push(text)
    line = ''
  }

  const parser = new Parser(
    {
      onopentag(name, { style = '', hidden, alt, href }) {
        tags++
        const rules = style.toLowerCase().replace(/\s+/g, '')
        const size = FONT_SIZE.exec(rules)?.[1]
        const parent = here()
        const element = {
          hidden: parent.hidden || UNSEEN.has(name) || hidden !== undefined || HIDING.test(rules),
          tiny: size === undefined ? parent.tiny : Number(size) === 0,
        }
        open.push(element)
        if (!INLINE.has(name)) endLine()
        if (element.hidden) return
        if (name === 'img' && alt) line += ` ${alt} `
        if (name === 'a' && href) links.push(href)
      },
      ontext(text) {
        const { hidden, tiny } = here()
        if (!hidden && !tiny && line.length < MAX_LINE * 2) line += text
      },
      onclosetag(name) {
        open.pop()
        if (!INLINE.has(name)) endLine()
      },
    },
    { decodeEntities: true },
  )
  // In pieces, so that a mail built to be slow is stopped early.
  for (let at = 0; at < html.length; at += CHUNK) {
    parser.write(html.slice(at, at + CHUNK))
    if (open.length > MAX_DEPTH) return refuse('has too many elements inside each other')
    if (tags > MAX_TAGS || lines.length > MAX_LINES) return refuse('has too many elements')
  }
  parser.end()
  endLine()
  return accept({ lines, links })
}
