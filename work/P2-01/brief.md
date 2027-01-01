# P2-01 Schema and migrations

Status: in-progress
Capstones: BE-01
Read: `docs/plan/05-database-identity.md` (data model, migration checklist), `docs/plan/CHANGES.md` (1, 2)

## Goal

The plan's tables exist in Postgres, created by a committed migration, and the database refuses bad data by itself.

## Build

- `packages/db/prisma/schema.prisma` with every table in section 5, and its first migration.
- What Prisma cannot express, as reviewed SQL in the migration: partial indexes, checks and the composite foreign key
  that ties a watch rule to a channel of the same user.
- The Prisma client inside `packages/db`, replacing the direct `pg` query used for health.
- `pnpm db:migrate`, and a seed of invented data built from `packages/testing`.
- `pnpm test:integration` applies the migrations and checks for drift first, so CI runs both with no workflow change (METHOD-1).

`prisma`, `@prisma/client` and `@prisma/adapter-pg` 7.10.1 are already verified; use the `add-dependency` skill to bring
them in.

## Prove

| Criterion                                                               | Test or command                                 |
| ----------------------------------------------------------------------- | ----------------------------------------------- |
| Migrations build an empty database, and running them again does nothing | Integration test, `BE-01`                       |
| The schema file and the migrations agree                                | Drift check inside `pnpm test:integration`      |
| A duplicate product, variant, event key or delivery is refused          | One integration test for each unique constraint |
| Money is an integer, and every time has a time zone                     | Integration test that reads the column types    |
| The status page still works                                             | The existing browser test                       |

## Not in this slice

Roles and row-level security (P2-02). Sign-in (P2-03). Repository functions nobody calls yet. Never `prisma db push`.

## Watch for

- The migration role and the app role differ from P2-02 on, so do not let app code depend on owning the tables.
- `events.dedupe_key` is the last guard against duplicate alerts. It needs a real unique constraint, not a check in code.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete.
