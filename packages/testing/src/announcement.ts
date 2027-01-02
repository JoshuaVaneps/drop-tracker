/**
 * The shape of an announcement, written out here because the domain's own tests use this builder, and importing the domain would
 * make a circle. The compiler compares the two wherever a test hands one to the domain.
 */
interface InventedAnnouncement {
  kind: 'DROP' | 'RESTOCK' | 'SALE'
  retailer: string
  name: string
  release:
    | { precision: 'time'; at: string; words: string }
    | { precision: 'day'; on: string; words: string }
    | { precision: 'unknown'; words?: string | undefined }
  announcedAt: string
  productUrl?: string | undefined
  pageUrl?: string | undefined
  sale?: { percentOff?: number | undefined; upTo: boolean; membersOnly: boolean } | undefined
}

export const buildAnnouncement = (changes: Partial<InventedAnnouncement> = {}): InventedAnnouncement => ({
  kind: 'DROP',
  retailer: 'example-outfitters',
  name: 'Night Market Collection',
  release: { precision: 'day', on: '2027-01-08', words: 'this Friday' },
  announcedAt: '2027-01-04T15:00:00Z',
  ...changes,
})
