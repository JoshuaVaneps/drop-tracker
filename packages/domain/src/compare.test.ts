import { describe, expect, test } from 'vitest'
import { buildAnnouncement } from '@drop-tracker/testing'
import { NAMELESS, announcementSchema, compareAnnouncement, wasAnnounced } from './index.js'
import type { Announcement, KnownAnnouncement, ProductNews, Release } from './index.js'

const CONNECTED = '2027-01-01T00:00:00Z'
const PRODUCT = 'https://shop.example/products/example-tee'
const day = (n: number, time = '15:00') =>
  `${new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10)}T${time}:00Z`
const on = (date: string) => ({ precision: 'day', on: date, words: 'x' }) as const
const at = (instant: string) => ({ precision: 'time', at: instant, words: 'x' }) as const
const off = (percentOff?: number) => ({
  kind: 'SALE' as const,
  name: 'Winter Sale',
  sale: { ...(percentOff !== undefined && { percentOff }), upTo: false, membersOnly: false },
})

/** Reads mails one after the other, as the worker will, and remembers what each one changed. */
function inbox({ connectedAt = CONNECTED, productNews = [] as ProductNews[] } = {}) {
  let known: KnownAnnouncement[] = []
  const read = (mail: Partial<Announcement>) => {
    const change = compareAnnouncement(buildAnnouncement(mail), known, { connectedAt, productNews })
    const id = change.id ?? `release-${known.length + 1}`
    known = [...known.filter((one) => one.id !== id), { ...change.next, id }]
    return change.news?.reason ?? 'silent'
  }
  return { read, all: () => known }
}

describe('SCN-35 a reminder is silent, and a changed date is news', () => {
  test('the same release told three times gives one alert', () => {
    const { read, all } = inbox()
    const mails = [
      { announcedAt: day(4) },
      { announcedAt: day(6), name: 'Night Market Collection!' },
      { announcedAt: day(7) },
    ]
    expect(mails.map(read)).toEqual(['FIRST', 'silent', 'silent'])
    expect(all()).toMatchObject([{ revision: 1, firstAnnouncedAt: day(4), lastAnnouncedAt: day(7) }])
  })

  test('another date gives one more alert, and a reminder of it none', () => {
    const { read, all } = inbox()
    expect(read({ announcedAt: day(4), release: on('2027-01-08') })).toBe('FIRST')
    expect(read({ announcedAt: day(5), release: on('2027-01-15') })).toBe('NEW_DATE')
    expect(read({ announcedAt: day(6), release: on('2027-01-15') })).toBe('silent')
    expect(all()).toMatchObject([{ revision: 2, release: { on: '2027-01-15' } }])
  })

  test('a date for a release that had none is news', () => {
    const { read } = inbox()
    read({ announcedAt: day(4), release: { precision: 'unknown' } })
    expect(read({ announcedAt: day(5), release: on('2027-01-15') })).toBe('NEW_DATE')
  })

  test.each([
    ['the time of a known day', on('2027-01-08'), at('2027-01-08T15:00:00Z'), { precision: 'time' }],
    // Nine in the evening in Los Angeles is already the next day in UTC.
    ['a late time on a known day', on('2027-01-08'), at('2027-01-09T05:00:00Z'), { precision: 'time' }],
    ['the day of a known time', at('2027-01-08T15:00:00Z'), on('2027-01-08'), { precision: 'time' }],
    ['no date', on('2027-01-08'), { precision: 'unknown', words: 'soon' } as const, { on: '2027-01-08' }],
  ])('%s is no change of date, and the exact one is kept', (_, before, now, kept) => {
    const { read, all } = inbox()
    read({ announcedAt: day(4), release: before })
    expect(read({ announcedAt: day(5), release: now })).toBe('silent')
    expect(all()).toMatchObject([{ release: kept }])
  })

  test('a date that has already passed is remembered without an alert', () => {
    const { read, all } = inbox()
    read({ announcedAt: day(4), release: { precision: 'unknown' } })
    expect(read({ announcedAt: day(6), release: at(day(5)) })).toBe('silent')
    expect(all()).toMatchObject([{ release: { at: day(5) } }])
  })

  test('a mail that is read late changes nothing that a newer one said', () => {
    const { read, all } = inbox()
    read({ announcedAt: day(6), release: on('2027-01-15') })
    expect(read({ announcedAt: day(4), release: on('2027-01-08') })).toBe('silent')
    expect(all()).toMatchObject([
      { release: { on: '2027-01-15' }, firstAnnouncedAt: day(4), lastAnnouncedAt: day(6) },
    ])
  })
})

describe('P3-05 a wrong match would hide an alert', () => {
  test('a mail read late is only joined when it is from the same week', () => {
    const { read } = inbox()
    read({ announcedAt: day(20), release: { precision: 'unknown' } })
    expect(read({ announcedAt: day(14), release: { precision: 'unknown' } })).toBe('silent')
    expect(read({ announcedAt: day(5), release: { precision: 'unknown' } })).toBe('FIRST')
  })

  test('the address of a product counts for more than a name', () => {
    const { read, all } = inbox()
    read({ announcedAt: day(4), name: 'A', productUrl: PRODUCT })
    read({ announcedAt: day(6), name: 'B' })
    read({ announcedAt: day(7), name: 'B', productUrl: PRODUCT })
    expect(all().find(({ name }) => name === 'A')).toMatchObject({ lastAnnouncedAt: day(7) })
    expect(all().find(({ name }) => name === 'B')?.productUrl).toBeUndefined()
  })

  test.each([
    ['another name', { name: 'Night Market Collection 2' }],
    ['another kind', { kind: 'RESTOCK' as const }],
    ['another retailer', { retailer: 'other-outfitters' }],
  ])('%s is another release', (_, other) => {
    const { read } = inbox()
    read({ announcedAt: day(4) })
    expect(read({ announcedAt: day(5), ...other })).toBe('FIRST')
  })

  test('the same name after a week is another release, however many mails came between', () => {
    const { read, all } = inbox()
    const heard = Array.from({ length: 15 }, (_, i) =>
      read({ announcedAt: day(1 + i), name: 'New arrivals', release: { precision: 'unknown' } }),
    )
    expect(heard.filter((one) => one === 'FIRST')).toHaveLength(2)
    expect(all()).toHaveLength(2)
  })

  test('a release that is still ahead stays the same one until a week after it', () => {
    const { read } = inbox()
    read({ announcedAt: day(1), release: on('2027-02-01') })
    expect(read({ announcedAt: day(30), release: on('2027-02-01') })).toBe('silent')
    expect(read({ announcedAt: day(38), release: { precision: 'unknown' } })).toBe('silent')
    expect(read({ announcedAt: day(42), release: { precision: 'unknown' } })).toBe('FIRST')
  })

  test.each(['DROP', 'RESTOCK', 'SALE'] as const)('two times %s without a name are two releases', (kind) => {
    const { read } = inbox()
    const mail = { ...(kind === 'SALE' ? off(40) : { kind }), name: NAMELESS[kind] }
    expect(read({ ...mail, announcedAt: day(4) })).toBe('FIRST')
    expect(read({ ...mail, announcedAt: day(5) })).toBe('FIRST')
    expect(read({ ...mail, announcedAt: day(5) })).toBe('silent')
  })

  test('two products with one name are two releases, and one product with two names is one', () => {
    const { read } = inbox()
    read({ announcedAt: day(4), productUrl: PRODUCT })
    expect(read({ announcedAt: day(5), productUrl: `${PRODUCT}-2` })).toBe('FIRST')
    expect(read({ announcedAt: day(6), productUrl: PRODUCT, name: 'Another name' })).toBe('silent')
  })
})

describe('P3-05 a sale that grows is news, because the first one may have been too small for an alert', () => {
  test.each([
    ['grows', 30, 50, 'BIGGER_SALE'],
    ['says how much after all', undefined, 40, 'BIGGER_SALE'],
    ['shrinks', 50, 20, 'silent'],
    ['stays', 50, 50, 'silent'],
    ['no longer says how much', 50, undefined, 'silent'],
  ])('a sale that %s', (_, before, now, heard) => {
    const { read, all } = inbox()
    read({ announcedAt: day(4), ...off(before) })
    expect(read({ announcedAt: day(5), ...off(now) })).toBe(heard)
    expect(all()).toMatchObject([{ sale: { percentOff: now ?? before } }])
  })
})

describe('SCN-33 what was in the inbox before it was connected', () => {
  test('is remembered without an alert, and so is a reminder of it later', () => {
    const { read, all } = inbox({ connectedAt: day(5) })
    expect(read({ announcedAt: day(3), release: on('2027-01-08') })).toBe('silent')
    expect(read({ announcedAt: day(4), release: on('2027-01-15') })).toBe('silent')
    expect(read({ announcedAt: day(6), release: on('2027-01-15') })).toBe('silent')
    expect(all()).toMatchObject([{ revision: 0, release: { on: '2027-01-15' } }])
  })

  test('still gives an alert when its date changes afterwards', () => {
    const { read, all } = inbox({ connectedAt: day(5) })
    read({ announcedAt: day(3), release: on('2027-01-08') })
    expect(read({ announcedAt: day(6), release: on('2027-01-15') })).toBe('NEW_DATE')
    expect(all()).toMatchObject([{ revision: 1 }])
  })
})

describe('SCN-43 an email and a website', () => {
  const news = { type: 'NEW_PRODUCT', productUrl: PRODUCT, at: day(5) } as const

  test('that name the same address give one alert, whichever comes first', () => {
    const websiteFirst = inbox({ productNews: [news] })
    expect(websiteFirst.read({ announcedAt: day(6), productUrl: PRODUCT })).toBe('silent')
    const emailFirst = inbox()
    emailFirst.read({ announcedAt: day(4), productUrl: PRODUCT })
    expect(wasAnnounced(news, emailFirst.all())).toBe(true)
  })

  test.each<[string, Partial<Announcement>]>([
    ['only the same name', {}],
    ['another address', { productUrl: `${PRODUCT}-2` }],
    ['another kind of news', { productUrl: PRODUCT, kind: 'RESTOCK' as const }],
    [
      'the same address long before',
      {
        productUrl: PRODUCT,
        announcedAt: '2026-11-01T00:00:00Z',
        release: { precision: 'unknown' } as const,
      },
    ],
  ])('are not joined by %s', (_, mail) => {
    const { read, all } = inbox({ productNews: [news], connectedAt: '2026-01-01T00:00:00Z' })
    expect(read({ announcedAt: day(4), ...mail })).toBe('FIRST')
    expect(wasAnnounced(news, all())).toBe(false)
  })

  test('an announcement that gave no alert does not silence the website', () => {
    const { read, all } = inbox({ connectedAt: day(5) })
    read({ announcedAt: day(4), productUrl: PRODUCT })
    expect(wasAnnounced(news, all())).toBe(false)
  })
})

test('SCN-38 nothing that comes out of an email speaks of stock', () => {
  const mail = buildAnnouncement({ kind: 'RESTOCK', name: 'Example Tee', productUrl: PRODUCT })
  const { next, news } = compareAnnouncement(mail, [], { connectedAt: CONNECTED })
  expect(news?.type).toBe('RESTOCK_ANNOUNCED')
  expect(Object.keys(next).sort()).toEqual([
    'firstAnnouncedAt',
    'kind',
    'lastAnnouncedAt',
    'name',
    'pageUrl',
    'productUrl',
    'release',
    'retailer',
    'revision',
    'sale',
  ])
})

test('SCN-35 reading any mails again, in any order, gives no second alert and no second release', () => {
  // A small generator with a fixed start, so a failure can be repeated.
  let seed = 20_270_101
  const random = (below: number) => {
    seed = (seed * 48_271) % 2_147_483_647
    return seed % below
  }
  const pick = <T>(...options: T[]): T => options[random(options.length)] as T
  for (let round = 0; round < 400; round++) {
    const mails = Array.from({ length: 2 + random(12) }, () => {
      const kind = pick('DROP', 'RESTOCK', 'SALE')
      const productUrl = pick(undefined, undefined, PRODUCT, `${PRODUCT}-2`)
      return buildAnnouncement({
        kind,
        name: pick('A', 'a!', 'B', NAMELESS[kind]),
        announcedAt: day(1 + random(40), pick('09:00', '15:00')),
        release: pick<Release>(
          { precision: 'unknown' },
          on(day(1 + random(50)).slice(0, 10)),
          at(day(1 + random(50))),
        ),
        ...(productUrl !== undefined && { productUrl }),
        ...(kind === 'SALE' && { sale: { percentOff: pick(20, 50), upTo: false, membersOnly: false } }),
      })
    })
    const { read, all } = inbox({ connectedAt: day(random(20)) })
    mails.forEach(read)
    const before = all().length
    const again = [...mails, ...mails.toReversed()].map(read)
    expect({ round, again: again.filter((one) => one !== 'silent'), releases: all().length }).toEqual({
      round,
      again: [],
      releases: before,
    })
  }
})

test('TEST-2 the builder makes valid announcements', () => {
  expect(announcementSchema.safeParse(buildAnnouncement()).success).toBe(true)
  expect(announcementSchema.safeParse(buildAnnouncement(off(40))).success).toBe(true)
})
