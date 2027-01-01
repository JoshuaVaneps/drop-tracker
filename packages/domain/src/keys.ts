/**
 * Names for events. The database accepts each one once, which is the last guard against a duplicate alert, so two different
 * events must never share a key and a retry must always give the same one.
 */

/** Encoding each part means an id with a slash in it cannot look like two parts. */
function key(...parts: [string, ...string[]]): string {
  if (parts.some((part) => part === '' || !part.isWellFormed())) {
    throw new Error('An event key needs every part, without broken characters.')
  }
  return parts.map((part) => encodeURIComponent(part)).join('/')
}

function revisionOf(revision: number): string {
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('A revision is a whole number from 1.')
  return String(revision)
}

/** One per product in a region, by the retailer's own id. */
export const newProductKey = (of: { retailer: string; region: string; externalProductId: string }): string =>
  key('new-product', of.retailer, of.region, of.externalProductId)

/** One per color of a product. `productId` is ours. */
export const newColorKey = (of: { productId: string; externalColorId: string }): string =>
  key('new-color', of.productId, of.externalColorId)

/** One per return to stock. `variantId` is ours, and the revision rises each time, so a second real restock is news. */
export const restockKey = (of: { variantId: string; revision: number }): string =>
  key('restock', of.variantId, revisionOf(of.revision))

/**
 * One per thing worth telling about an announcement: the first time, and each changed date. Made from our id and not from the
 * name, or next year's "Summer Sale" would be taken for this year's.
 */
export const announcementKey = (of: { announcementId: string; revision: number }): string =>
  key('announcement', of.announcementId, revisionOf(of.revision))
