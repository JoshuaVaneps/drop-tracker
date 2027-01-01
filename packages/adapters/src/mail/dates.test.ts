import { describe, expect, test } from 'vitest'
import { releaseFrom } from './dates.js'

/** Monday 4 January 2027, 10 in the morning in New York. */
const MONDAY = new Date('2027-01-04T15:00:00Z')
const read = (text: string, arrived = MONDAY) => releaseFrom([text], arrived)

describe('SCN-40 a time with a zone is exact, and a day stays a day', () => {
  test.each([
    ['Drops Friday at 10am ET', '2027-01-08T15:00:00.000Z'],
    ['Launching January 8 at 9 a.m. Pacific', '2027-01-08T17:00:00.000Z'],
    ['Available Friday 1/8 9AM PT / 12PM ET', '2027-01-08T17:00:00.000Z'],
    ['Dropping tomorrow at noon EST', '2027-01-05T17:00:00.000Z'],
    // Summer time: 10 in New York is 14 UTC, not 15.
    ['Drops July 9 at 10am ET', '2027-07-09T14:00:00.000Z'],
    ['Drops July 9 at 10am EST', '2027-07-09T14:00:00.000Z'],
    ['Drops Jan. 8 at 10am ET', '2027-01-08T15:00:00.000Z'],
    ['Drops Friday @ 10AM ET', '2027-01-08T15:00:00.000Z'],
    ['Launching January 8 | 10AM ET', '2027-01-08T15:00:00.000Z'],
    ['Launching January 8 at 12am ET', '2027-01-08T05:00:00.000Z'],
    ['Drops Friday at 10am ET with free shipping', '2027-01-08T15:00:00.000Z'],
    [
      'The offer begins 12/31/26 at 9:00 AM Pacific Time ("PT") and ends 01/07/27 at 11:59 PM PT',
      '2026-12-31T17:00:00.000Z',
    ],
  ])('%s', (text, at) => {
    expect(read(text)).toMatchObject({ precision: 'time', at })
  })

  test.each([
    ['Drops this Friday', '2027-01-08'],
    ['Coming January 8', '2027-01-08'],
    ['Launching Friday, January 8th', '2027-01-08'],
    ['Launching 1/13', '2027-01-13'],
    ['Available today', '2027-01-04'],
    // A time without a zone could be any of four, so only the day is claimed.
    ['Drops Friday at 10am', '2027-01-08'],
    ['Available January 8, 2027 until January 10', '2027-01-08'],
    // Three countries call their time IST.
    ['Drops Friday at 10am IST', '2027-01-08'],
    // Midnight is either end of Friday.
    ['Drops Friday at midnight ET', '2027-01-08'],
    ['Drops Friday at 12am ET', '2027-01-08'],
  ])('%s', (text, on) => {
    expect(read(text)).toMatchObject({ precision: 'day', on })
  })

  test('the words are kept, so a person can judge', () => {
    expect(read('The new one drops Friday at 10am ET, do not miss it')).toMatchObject({
      words: 'Friday at 10am ET',
    })
  })
})

describe('SCN-39 words that could mean two dates give "unknown"', () => {
  test.each([
    ['another weekday than the date has', 'Drops Friday, January 9'],
    ['a day and month that could be swapped', 'Launching 1/8'],
    ['"next Friday"', 'Dropping next Friday'],
    ['two different days', 'Drops January 8 in stores. Available January 15 online'],
    ['a named day', 'Coming Black Friday'],
    ['the end of tonight', 'Dropping tonight at midnight ET'],
    ['the end of tonight, in numbers', 'Drops tonight at 12am ET'],
    ['the end of another night', 'Launching Thursday night at midnight ET'],
    ['a weekday with the day of the month', 'Coming Friday the 15th at 10am ET'],
    ['the same with a comma', 'Drops this Friday, the 15th'],
    ['a weekday with a date in dots', 'Drops Friday 1.15 at 10am ET'],
    ['every Friday', 'Drops every Friday at 10am ET'],
    ['one Friday of a month', 'Launches the first Friday of February'],
    ['a date that was more likely last year', 'Launched, and available since December 20'],
  ])('%s', (_, text) => {
    const release = read(text)
    expect(release.precision).toBe('unknown')
    expect(release.words).toBeTruthy()
  })

  test('"next Friday" on a Saturday, where only one Friday is within a week', () => {
    expect(read('Dropping next Friday', new Date('2027-01-09T18:00:00Z')).precision).toBe('unknown')
  })

  test('the name of today, which could mean next week', () => {
    expect(read('Drops Monday').precision).toBe('unknown')
  })

  test('"today", when it is already tomorrow for some readers', () => {
    // Half past midnight in New York, and still the evening before in Los Angeles.
    expect(read('Available today', new Date('2027-01-05T05:30:00Z')).precision).toBe('unknown')
    expect(read('Drops January 8', new Date('2027-01-05T05:30:00Z'))).toMatchObject({ on: '2027-01-08' })
  })

  test.each([
    ['New styles, coming soon', 'coming soon'],
    ['Just landed: the spring edit', 'Just landed'],
  ])('"%s" keeps its words', (text, words) => {
    expect(read(text)).toEqual({ precision: 'unknown', words })
  })

  test.each([
    'Free shipping and free returns within 90 days',
    'Sale ends Friday',
    'Available until January 8',
    'New for January, available in stores',
    'Styles you may like, back by demand',
    'Available now at 10am ET prices',
    'Available in 3 sizes',
    'Available for returns within 90 days',
    'Order now, arrives by January 12',
    'Drop off your return by January 31',
    'Available for pickup January 9',
    'Coming back in 3 weeks',
    'Nothing about a date',
    'We met on January 8',
  ])('no release date is found in "%s"', (text) => {
    const release = read(text)
    expect(release.precision).toBe('unknown')
  })
})
