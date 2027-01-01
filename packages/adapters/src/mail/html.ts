import { accept, cleanText, refuse } from '@drop-tracker/domain'
import type { Result } from '@drop-tracker/domain'
import { Parser } from 'htmlparser2'

export interface VisibleText {
  /** One for each block a person sees, with the descriptions of pictures. Menus are left out. */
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
  'iframe',
  'datalist',
  'object',
  'video',
  'audio',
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
/** Zero in any unit: 0, 0px, .0, 0%. */
const ZERO = /^[+-]?(?:0+(?:\.0*)?|\.0+)(?:[a-z]+|%)?$/
const isZero = (value: string | undefined): boolean => value !== undefined && ZERO.test(value)
const MAX_STYLE = 2_000

function styleOf(text: string): Map<string, string> {
  const rules = text
    .slice(0, MAX_STYLE)
    .toLowerCase()
    .replace(/\/\*.*?\*\//gs, '')
  return new Map(
    rules.split(';').map((rule) => {
      const [name = '', ...value] = rule.split(':')
      return [
        name.trim(),
        value
          .join(':')
          .trim()
          .replace(/!important$/, '')
          .trimEnd(),
      ]
    }),
  )
}

/** Hidden by the element's own style. Rules in a `<style>` block and text in the color of its background are not noticed. */
function hides(style: ReadonlyMap<string, string>): boolean {
  const is = (name: string, ...values: string[]) => values.includes(style.get(name) ?? '')
  const clipped = is('overflow', 'hidden') || is('overflow-y', 'hidden') || is('overflow-x', 'hidden')
  return (
    is('display', 'none') ||
    is('visibility', 'hidden', 'collapse') ||
    isZero(style.get('opacity')) ||
    isZero(style.get('max-height')) ||
    (clipped && ['height', 'width', 'max-width'].some((name) => isZero(style.get(name)))) ||
    /\bscale\((?:0+(?:\.0*)?|\.0+)[,)]/.test(style.get('transform') ?? '') ||
    ['left', 'top', 'text-indent', 'margin-left', 'margin-top'].some(
      (name) => Number.parseFloat(style.get(name) ?? '0') <= -500,
    )
  )
}

/** Text too small to see, or transparent. Undefined when the style does not say. */
function unreadable(style: ReadonlyMap<string, string>): boolean | undefined {
  const size =
    style.get('font-size') ?? /(?:^|\s)([\d.]+(?:[a-z]+|%)?)(?=\/|\s)/.exec(style.get('font') ?? '')?.[1]
  const color = style.get('color')
  if (color === 'transparent') return true
  if (size === undefined) return undefined
  return isZero(size) || (/^[\d.]+px$/.test(size) && Number.parseFloat(size) < 1)
}

const CHUNK = 16_384
const MAX_DEPTH = 400
const MAX_TAGS = 30_000
const MAX_LINES = 2_000
export const MAX_LINE = 2_000
/** This many links side by side, or short lines in a row that are only a link, are a menu. */
const MENU = 4
const MENU_ENTRY = 40

interface Line {
  text: string
  /** How many links it holds, or 0 when some of its text is outside them. */
  links: number
}

function withoutMenus(lines: readonly Line[]): string[] {
  const isEntry = (line: Line | undefined) =>
    line !== undefined && line.links > 0 && line.text.length <= MENU_ENTRY
  const kept: string[] = []
  for (let at = 0; at < lines.length;) {
    let end = at
    while (isEntry(lines[end])) end++
    if (end - at >= MENU) {
      at = end
      continue
    }
    for (const { text, links } of lines.slice(at, Math.max(end, at + 1))) if (links < MENU) kept.push(text)
    at = Math.max(end, at + 1)
  }
  return kept
}

interface Element {
  hidden: boolean
  /** Text of size 0, or transparent. Unlike `hidden`, something inside can be visible again, and pictures always are. */
  tiny: boolean
  link: boolean
}

/** What a person sees in an HTML mail. Nothing is fetched, and text that is hidden by its own style is left out. */
export function visibleText(html: string): Result<VisibleText> {
  const lines: Line[] = []
  const links: string[] = []
  const open: Element[] = []
  let line = ''
  let linksInLine = 0
  let outsideLinks = false
  let tags = 0

  const here = (): Element => open.at(-1) ?? { hidden: false, tiny: false, link: false }
  const endLine = () => {
    const text = cleanText(line.slice(0, MAX_LINE * 2)).slice(0, MAX_LINE)
    if (text && text !== lines.at(-1)?.text) lines.push({ text, links: outsideLinks ? 0 : linksInLine })
    line = ''
    linksInLine = 0
    outsideLinks = false
  }

  const parser = new Parser(
    {
      onopentag(name, { style = '', hidden, alt, href, open: shown }) {
        tags++
        const rules = styleOf(style)
        const parent = here()
        const element = {
          hidden:
            parent.hidden ||
            UNSEEN.has(name) ||
            hidden !== undefined ||
            (name === 'dialog' && shown === undefined) ||
            hides(rules),
          tiny: unreadable(rules) ?? parent.tiny,
          link: parent.link || name === 'a',
        }
        open.push(element)
        if (!INLINE.has(name)) endLine()
        if (element.hidden) return
        if (name === 'img' && alt) {
          line += ` ${alt} `
          if (!element.link) outsideLinks = true
        }
        if (name === 'a' && href) {
          links.push(href)
          linksInLine++
        }
      },
      ontext(text) {
        const { hidden, tiny, link } = here()
        if (!hidden && !tiny && line.length < MAX_LINE * 2) {
          line += text
          if (!link && /[\p{L}\d]/u.test(text)) outsideLinks = true
        }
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
  return accept({ lines: withoutMenus(lines), links })
}
