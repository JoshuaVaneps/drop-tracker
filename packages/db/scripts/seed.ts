// Fills the local database with invented data: pnpm db:seed. Safe to run again.
import { createClient } from '../src/client.js'
import { insertSample } from './sample.js'

const url = process.argv[2]
if (!url) throw new Error('Run pnpm db:seed.')
const { prisma, close } = createClient(url)
try {
  await insertSample(prisma, 'example-outfitters', 20)
  console.log(
    `Seeded: ${await prisma.product.count()} products, ${await prisma.watchRule.count()} watch rules.`,
  )
} finally {
  await close()
}
