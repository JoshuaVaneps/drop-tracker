import { buildProduct } from '@drop-tracker/testing'
import type { PrismaClient } from '../src/generated/client.js'

export interface Sample {
  retailerId: string
  monitorId: string
  productId: string
  colorwayId: string
  variantId: string
  eventId: string
  ada: SampleUser
  ben: SampleUser
}
export interface SampleUser {
  id: string
  subject: string
  channelId: string
  ruleId: string
  deliveryId: string
}
export const SAMPLE_ISSUER = 'https://issuer.example'

const SEEN = new Date('2027-01-01T12:00:00Z')

/**
 * An invented shop watched by two invented people. `key` keeps one sample apart from another, so tests can share a
 * database. Running it twice with the same key changes nothing.
 */
export async function insertSample(prisma: PrismaClient, key: string, products = 1): Promise<Sample> {
  const retailer = await prisma.retailer.upsert({
    where: { slug: key },
    update: {},
    create: { slug: key, name: 'Example Outfitters', domain: 'shop.example', enabled: true },
  })
  const place = {
    retailerId: retailer.id,
    region: 'US',
    approvedUrl: 'https://shop.example/new-arrivals',
  }
  const source = await prisma.source.upsert({
    where: { retailerId_region_approvedUrl: place },
    update: {},
    create: { ...place, mode: 'HTML', minIntervalSeconds: 1_800, parserVersion: '1' },
  })
  const monitor = await prisma.monitor.upsert({
    where: { sourceId: source.id },
    update: {},
    create: { sourceId: source.id, intervalSeconds: 1_800 },
  })

  const ids: { productId: string; colorwayId: string; variantId: string }[] = []
  for (let n = 1; n <= products; n++) {
    const item = buildProduct(n)
    const identity = { retailerId: retailer.id, region: 'US', externalProductId: item.id }
    const times = { firstSeenAt: SEEN, lastSeenAt: SEEN }
    const product = await prisma.product.upsert({
      where: { retailerId_region_externalProductId: identity },
      update: {},
      create: { ...identity, name: item.name, canonicalUrl: `https://shop.example/p/${item.id}`, ...times },
    })
    const colorId = { productId: product.id, externalColorId: item.colorId }
    const colorway = await prisma.colorway.upsert({
      where: { productId_externalColorId: colorId },
      update: {},
      create: { ...colorId, label: item.color, ...times },
    })
    for (const [size, stock] of Object.entries(item.sizes)) {
      const variantKey = {
        colorwayId: colorway.id,
        externalVariantId: `${item.id}-${item.colorId}-${size}`,
      }
      const variant = await prisma.variant.upsert({
        where: { colorwayId_externalVariantId: variantKey },
        update: {},
        create: {
          ...variantKey,
          size,
          availability: stock === 'in' ? 'IN_STOCK' : stock === 'out' ? 'OUT_OF_STOCK' : 'UNKNOWN',
          priceMinor: item.priceMinor,
          currency: 'USD',
          lastObservedAt: SEEN,
          lastConfirmedAt: SEEN,
        },
      })
      ids.push({ productId: product.id, colorwayId: colorway.id, variantId: variant.id })
    }
  }
  const [first] = ids
  if (!first) throw new Error('A sample needs at least one product.')

  const dedupeKey = `new-product/${key}/US/1`
  const event = await prisma.event.upsert({
    where: { dedupeKey },
    update: {},
    create: {
      dedupeKey,
      monitorId: monitor.id,
      retailerId: retailer.id,
      type: 'NEW_PRODUCT',
      productId: first.productId,
      occurredAt: SEEN,
      payload: {},
    },
  })

  const person = async (name: string): Promise<SampleUser> => {
    const subject = `${name}-${key}`
    const who = { issuer: SAMPLE_ISSUER, cognitoSub: subject }
    const user = await prisma.profile.upsert({
      where: { issuer_cognitoSub: who },
      update: {},
      create: who,
    })
    const address = { userId: user.id, type: 'EMAIL' as const, recipient: `${name}@example.com` }
    const channel = await prisma.notificationChannel.upsert({
      where: { userId_type_recipient: address },
      update: {},
      create: address,
    })
    const rule =
      (await prisma.watchRule.findFirst({ where: { userId: user.id } })) ??
      (await prisma.watchRule.create({
        data: {
          userId: user.id,
          monitorId: monitor.id,
          channelId: channel.id,
          eventTypes: ['NEW_PRODUCT', 'RESTOCK'],
        },
      }))
    const message = { eventId: event.id, userId: user.id, channelId: channel.id }
    const delivery = await prisma.notificationDelivery.upsert({
      where: { eventId_userId_channelId: message },
      update: {},
      create: message,
    })
    return { id: user.id, subject, channelId: channel.id, ruleId: rule.id, deliveryId: delivery.id }
  }
  return {
    retailerId: retailer.id,
    monitorId: monitor.id,
    ...first,
    eventId: event.id,
    ada: await person('ada'),
    ben: await person('ben'),
  }
}
