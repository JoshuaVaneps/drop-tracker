# What P2-01 taught

## 1. What did we implement?

All 17 tables of the plan, described in `packages/db/prisma/schema.prisma` and created by one committed migration. Prisma
wrote most of that migration. The end of it is ours: checks and partial indexes that Prisma's schema language cannot
express. The API's health query now goes through the Prisma client in `packages/db/src/client.ts`.

`scripts/db.mjs` holds the database jobs: migrate, draft a migration, seed, and test. The tests use a separate database that
is made again each run.

## 2. Why this way?

- **The database enforces the rules that must never break.** Two workers can both check "does this event exist?" and both
  see no. Only a unique constraint on `events.dedupe_key` stops the second insert.
- **A two-column key ties a channel to its owner.** `watch_rules (channel_id, user_id)` points at
  `notification_channels (id, user_id)`. A rule that borrows someone else's channel cannot be stored, whatever the code does.
- **Money is a whole number of cents.** `0.1 + 0.2` is not `0.3` in floating point.
- **Every time carries a time zone.** Without one, the same value means different moments on different servers.
- **Partial indexes for due work.** Almost every delivery is finished. An index of only the pending ones stays small.

## 3. What alternatives exist?

- Drizzle or Kysely: closer to SQL, less generated code. The capstone names Prisma or Mongoose.
- Migrations as plain SQL files. Full control, but the types in the code would have to be kept in step by hand.
- `prisma db push`: fast for a prototype. It leaves no history and can drop data, so it is not used here.
- Random ids made by the app instead of by Postgres. Both work; a database default covers every way a row can be made.

## 4. What are the trade-offs?

- Checks live in the migration only. Someone reading `schema.prisma` does not see them, so a test lists each one.
- Prisma's drift check does not look at checks or partial indexes. `schema.int.test.ts` does.
- Ids in random order spread inserts across an index. That costs speed at a size this project will not reach.
- `monitor_seen.subject_id` can point at three tables, so it has no foreign key. The worker has to keep it right.
- Two-column keys on `events` stop it mixing one product with another's color. Each needs an extra unique index on the
  table it points at, and a key with an empty column is not checked at all, so a check covers that case.
- An event also names its monitor, and the database does not check that the monitor watches the event's shop. The worker
  has to keep that right.
- Work that is waiting must have a time, because `<= now()` never matches an empty value. Whoever enables a monitor has to
  set `next_due_at` in the same statement.
- Email addresses are compared without case, by an index on `lower(recipient)`. Prisma cannot describe it, so a test
  covers it.
- Deleting an operator's profile keeps their manual scans but empties the name. The history survives; who did it does not.
- All health checks share one query. After a hang, the answer stays "down" until that query times out, up to 10 seconds.

## 5. How would I troubleshoot it?

Ask whether the migration ran, then whether the constraint exists, then what the code sent. `pnpm db:migrate` says which
migrations are pending.

A migration that fails blocks the next ones. Repair the rows it names, run `prisma migrate resolve --rolled-back <name>` in
`packages/db`, then migrate again.

**Cause a failure on purpose.** In `packages/db/prisma/schema.prisma`, give `Retailer` a new line, `country String?`. Do not
write a migration. Run `pnpm test:integration`. Before you do, guess which test fails and what it says. Then undo it with
`git restore packages/db/prisma/schema.prisma` and run `pnpm install` to regenerate the client.

## 6. What should I understand independently of this project?

- Primary, unique and foreign keys, and what each one refuses.
- Why "check, then insert" is not safe with two processes.
- What an index costs on writes, and when a partial one helps.
- Why a migration that has run must never be edited.
- Expand and contract: how to change a table while the old version of the app still runs.

## 7. What interview questions could come from it?

- How do you guarantee something happens once when two workers run at the same time?
- Where should a business rule live: the database, the application or both?
- How would you rename a column without downtime?
- How do you store money and time, and why?
- What is schema drift, and how would you find it?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
