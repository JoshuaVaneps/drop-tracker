import { cleanText } from '@drop-tracker/domain'
import type { Release } from '@drop-tracker/domain'
import { casual } from 'chrono-node'
import type { ParsedResult } from 'chrono-node'

/**
 * When something is released, from the words of a mail. chrono-node finds the dates and says which parts it guessed.
 * Everything here exists to throw its guesses away: words that could mean two dates give "unknown" (SCN-39).
 */

const BEGINS =
  /\b(?:drop(?:s|ping)?|launch(?:es|ing)?|land(?:s|ing)?|available|(?:go(?:es|ing)?|is) live|arriv(?:es?|ing)|releas(?:es?|ing)|starts?|starting|begins?|kicks? off|opens?|coming|back|valid|from)\b/i
const ENDS = /\b(?:through|thru|until|till|ends?|ending|expires?|last chance)\b.*$/i
const VAGUE =
  /\b(?:(?:coming|dropping|launching|back) soon|this weekend|next week|later this (?:week|month|year)|just (?:landed|dropped|launched)|(?:(?<!check )out|available|live) now|now (?:live|available))\b/i
const RELATIVE = /\b(?:today|tonight|tomorrow)\b/i
const WEEKDAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i
const NAMED_DAY = /\b(?:black|cyber|good|super)\s*$/i
const ZONE = /\b(?:[ECMP][SD]?T|UTC|GMT)\b/
/** "Within 90 days" and "in 3 weeks" are mostly about returns and delivery. */
const DURATION = /\b(?:minutes?|hours?|days?|weeks?|months?|years?)\b/i
const DAY_MS = 86_400_000
/** Each one takes time to read, and no real mail has nearly as many about a release. */
const MAX_SENTENCES = 40
/** A date without a year further ahead than this was more likely in the past. */
const MAX_AHEAD_MS = 200 * DAY_MS

/** Our readers' possible "today". When the two ends of the country give different days, the day is not certain. */
const ZONES = ['ET', 'PT']

const ZONE_NAMES =
  /\b(Eastern|Central|Mountain|Pacific)(?:\s+(?:Standard|Daylight))?(?:\s+Time)?\b(?:\s*\("?[A-Z]{2,3}"?\))?/gi
const tidy = (text: string): string =>
  cleanText(text)
    .replace(/\b([ap])\.m\.?/gi, '$1m')
    .replace(ZONE_NAMES, (_, zone: string) => `${zone.charAt(0).toUpperCase()}T`)
    // Retailers write "EST" all year and mean the time in New York. Arizona really has MST all year.
    .replace(/\b([ECP])[SD]T\b/g, '$1T')
    .replace(/\s*(?:@|\|(?=\s*\d{1,2}(?::\d\d)?\s*[ap]m\b))\s*(?=\d)/gi, ' at ')

const ABBREVIATION =
  /\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|mon|tues?|wed|thurs?|fri|sat|sun|no|vol)\.$/i

/** The sentences of a line, where the dot of "Jan. 8" ends none. */
export function sentencesOf(line: string): string[] {
  const sentences: string[] = []
  for (const part of tidy(line).split(/(?<=[.!?|])\s+/)) {
    const last = sentences.at(-1)
    if (last !== undefined && ABBREVIATION.test(last)) sentences[sentences.length - 1] = `${last} ${part}`
    else sentences.push(part)
  }
  return sentences
}

const RELEASES = /\b(?:drop(?:s|ping)|launch(?:es|ing)?|lands|landing|releas(?:es|ing)|go(?:es|ing)? live)\b/i
/** When a parcel arrives or must go back. "Drops Friday, with free shipping" is still a release. */
const LOGISTICS =
  /\b(?:returns?|refunds?|shipping|ships|shipped|deliver\w*|pick-? ?up|order (?:now|by|before|today))\b|\bby (?:\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun))/i

const AT_NIGHT = /\b(?:tonight|night)\b/i
const MIDNIGHT = /\bmidnight\b/i
const TWELVE = /\b12(?::00)? ?am\b/i
/** "Friday the 15th", "Friday 1.15", "the first Friday of": more than a weekday, and chrono-node reads only the weekday. */
const MORE_AFTER = /^[,\s]*(?:(?:the )?\d{1,2}(?:st|nd|rd|th)\b|\d{1,2}[./-]\d|(?:of|in|after|before)\b)/i
const MORE_BEFORE = /\b(?:first|second|third|fourth|last|every|each|\d{1,2}(?:st|nd|rd|th)),?\s*$/i

const utcDay = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day)

interface Found {
  day: string
  at: string | undefined
  words: string
}

/** One date, or undefined when any part that matters was a guess. */
function certain(result: ParsedResult, text: string, arrived: Date, arrivalDay: number): Found | undefined {
  const { start } = result
  const [year, month, day] = [start.get('year'), start.get('month'), start.get('day')]
  if (year === null || month === null || day === null || /\bnow\b/i.test(result.text)) return undefined
  const time = utcDay(year, month, day)
  const weekday = new Date(time).getUTCDay()

  if (start.isCertain('day') && start.isCertain('month')) {
    if (start.isCertain('weekday') && start.get('weekday') !== weekday) return undefined
    const [, first = '', second = ''] = /(?:^|\D)(\d{1,2})[/.-](\d{1,2})(?:\D|$)/.exec(result.text) ?? []
    if (first !== '' && first !== second && Number(first) <= 12 && Number(second) <= 12) {
      const swapped = new Date(utcDay(year, Number(second), Number(first))).getUTCDay()
      if (!start.isCertain('weekday') || swapped === weekday) return undefined
    }
    if (!start.isCertain('year') && Math.abs(time - arrived.getTime()) > MAX_AHEAD_MS) return undefined
  } else {
    if (!WEEKDAY.test(result.text) || /\b(?:next|last)\b/i.test(result.text)) return undefined
    const before = text.slice(0, result.index)
    const after = text.slice(result.index + result.text.length)
    if (NAMED_DAY.test(before) || MORE_BEFORE.test(before) || MORE_AFTER.test(after)) return undefined
    if (/\b\d{1,2}\.\d{1,2}\b/.test(result.text)) return undefined
    // "Friday", on a Friday, is today or next week.
    if (time - arrivalDay < DAY_MS || time - arrivalDay >= 7 * DAY_MS) return undefined
  }
  // "Friday at midnight" can be either end of Friday, and "tonight at midnight" is tomorrow.
  const midnight = MIDNIGHT.test(text) || TWELVE.test(text)
  if (midnight && AT_NIGHT.test(text)) return undefined
  const whichEnd = midnight && (MIDNIGHT.test(text) || !start.isCertain('day'))
  const exact =
    !whichEnd && start.isCertain('hour') && start.isCertain('timezoneOffset') && ZONE.test(result.text)
  return {
    day: new Date(time).toISOString().slice(0, 10),
    at: exact ? start.date().toISOString() : undefined,
    words: result.text.slice(0, 200),
  }
}

type Reading = { kind: 'nothing' } | { kind: 'doubt'; words: string } | { kind: 'found'; found: Found }

function readSentence(sentence: string, arrived: Date): Reading {
  const text = sentence.replace(ENDS, '')
  const perZone = ZONES.map((timezone) => {
    const reference = { instant: arrived, timezone }
    const today = casual.parse('today', reference)[0]?.start
    const arrivalDay = utcDay(today?.get('year') ?? 0, today?.get('month') ?? 0, today?.get('day') ?? 0)
    return casual.parse(text, reference, { forwardDate: true }).map((result) => ({
      // A bare time, a month or "now" is not a date, so it casts no doubt on one beside it.
      dated: result.start.isCertain('day') || WEEKDAY.test(result.text) || RELATIVE.test(result.text),
      words: result.text.slice(0, 200),
      found: certain(result, text, arrived, arrivalDay),
    }))
  })
  const dated = perZone
    .flat()
    .filter((one) => one.dated && !/\bnow\b/i.test(one.words) && !DURATION.test(one.words))
  const [first] = dated
  if (!first) return { kind: 'nothing' }
  const found = dated.flatMap((one) => one.found ?? [])
  const days = new Set(found.map(({ day }) => day))
  const [best] = found
  if (!best || found.length < dated.length || days.size > 1) return { kind: 'doubt', words: first.words }
  const times = new Set(found.flatMap(({ at }) => at ?? []))
  const exact = times.size === 1 ? found.find(({ at }) => at !== undefined) : undefined
  return { kind: 'found', found: exact ?? { ...best, at: undefined } }
}

export function releaseFrom(lines: readonly string[], arrived: Date): Release {
  const sentences = lines
    .flatMap(sentencesOf)
    .filter((sentence) => BEGINS.test(sentence) && (RELEASES.test(sentence) || !LOGISTICS.test(sentence)))
    .slice(0, MAX_SENTENCES)
  const readings = sentences.map((sentence) => readSentence(sentence, arrived))
  const found = readings.flatMap((reading) => (reading.kind === 'found' ? [reading.found] : []))
  const doubt = readings.flatMap((reading) => (reading.kind === 'doubt' ? [reading.words] : []))
  const [first] = found
  if (first && doubt.length === 0 && new Set(found.map(({ day }) => day)).size === 1) {
    const times = found.filter(({ at }) => at !== undefined)
    const [exact] = times
    if (exact?.at !== undefined && new Set(times.map(({ at }) => at)).size === 1) {
      return { precision: 'time', at: exact.at, words: exact.words }
    }
    return { precision: 'day', on: first.day, words: first.words }
  }
  const words =
    first?.words ??
    doubt[0] ??
    lines.map((line) => VAGUE.exec(line)?.[0]).find((match) => match !== undefined)
  return words === undefined ? { precision: 'unknown' } : { precision: 'unknown', words }
}
