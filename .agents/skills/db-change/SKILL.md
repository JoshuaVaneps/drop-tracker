---
name: db-change
description: Change the database schema safely. Covers the Prisma edit, migration, grants, row-level security and the isolation test. Use for any change under packages/db/prisma or any new user-owned table.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Change the database

1. Read `docs/plan/05-database-identity.md` and rules ARCH-5, DATA-1 and DATA-3.
2. Edit `packages/db/prisma/schema.prisma`. UUID keys, `timestamptz` in UTC, money as integer minor units, a unique constraint for every "only once".
3. Create the migration without applying it (`prisma migrate dev --create-only`), **read the SQL**, and add by hand what Prisma cannot express: partial indexes, checks, grants, policies.
4. A user-owned table needs, in the same migration: `ENABLE` and `FORCE ROW LEVEL SECURITY`, a policy on the transaction's actor, and grants for the API and worker roles only.
5. Expand, then contract. A release must run against the schema before and after it. Never edit a merged migration.
6. Add integration tests against real Postgres: the constraint refuses a duplicate, user A cannot see or change user B's row, and a query with no actor returns nothing.
7. Run `pnpm check:all`.

Never use `db push` or `migrate dev` on a shared database.
