import { defineConfig } from 'prisma/config'

// scripts/db.mjs supplies the address. Generating the client needs none, so its absence is not an error here.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.MIGRATION_DATABASE_URL ?? '' },
})
