# What P2-02 taught

## 1. What did we implement?

Two database roles for the app, one for the API and one for the worker, and row-level security on the seven tables that hold
people's data. `withActor()` in `packages/db/src/actor.ts` opens a transaction, tells Postgres who it is for, and runs the
work. Inside it, `select * from watch_rules` returns that person's rules and nothing else.

The rules for who may touch what are in one migration, `roles_and_row_security`.

## 2. Why this way?

- **Two locks instead of one.** The code still asks for the right rows. If it forgets, the database refuses anyway.
- **Nothing is allowed by default.** A new table gives neither role anything until a migration grants it. A test finds any
  table with a `user_id` and fails if row security is missing.
- **The setting lasts for one transaction.** Connections are shared between requests. A setting that outlived its
  transaction would hand one person's identity to the next.
- **The worker never sees who people are.** It needs rules and addresses to send to, not names or sign-in ids, so it has no
  access to `profiles`.
- **Some columns are closed too.** The API cannot write `verified_at`, so a bug there cannot make an address look proven. The
  worker can record a result, but not change whose message it is.
- **The role travels with the person.** Only an operator may ask for a scan. The API checks it, and so does the database.

## 3. What alternatives exist?

- Filter in the application only. Simple, and one missing `where` is a data leak.
- A schema or a database for each person. Strong separation, and painful migrations.
- One database role per person. Postgres supports it, but connection pools do not work well that way.
- Prisma client extensions that add the filter. Still application code: raw SQL goes around it.

## 4. What are the trade-offs?

- Each request now costs a transaction and about four short queries before its real work.
- The database trusts whatever `withActor()` tells it. This protects against forgotten filters, not against an attacker who
  can run any SQL as the API.
- `FORCE` applies to the table's owner too. Locally the owner is a superuser, which ignores that. In the cloud it will not
  be, so a migration that has to change people's rows must add a policy for itself, or it will change nothing, silently.
- A query that runs for 4 seconds is stopped. That is deliberate. Before, the app gave up on a slow query while Postgres kept
  working on it, and the connection went back to the pool **still acting for the last person**. The next query on it could see
  that person's rows, and the next commit saved work they had been told had failed. All tests passed at the time. An
  independent review found it.
- The `events` table is not filtered by person. Which events someone may see is decided in P5.

## 5. How would I troubleshoot it?

"Permission denied" means a missing grant. "Violates row-level security policy" means a write for the wrong person. An empty
result where you expected rows usually means the query ran outside `withActor()`.

**Cause a failure on purpose.** In `packages/db/src/actor.ts`, find the line that sets `app.user_id` and change its `true` to
`false`. Guess which tests fail and why, then run `pnpm test:integration`. Undo it with
`git restore packages/db/src/actor.ts`.

To look for yourself, open a session with the API's role:

```bash
docker exec -it drop-tracker-postgres-1 psql -h 127.0.0.1 -U drop_tracker_api drop_tracker
```

Run `select count(*) from watch_rules;`. After `pnpm db:seed` there are two, but you will see zero. (Inside the container no password is asked for. From outside it is.)

## 6. What should I understand independently of this project?

- The difference between signing in (who are you?) and permission (what may you do?).
- Grants, which work on tables and columns, and policies, which work on rows. Both must allow an action.
- `USING`, which decides the rows you can see, and `WITH CHECK`, which decides the rows you can write.
- Why table owners and superusers are special.
- What a connection pool shares between requests.

## 7. What interview questions could come from it?

- How do you keep one customer's data away from another's in a shared database?
- What is defense in depth? Give an example from something you built.
- How can connection pooling break security that works in a test?
- How do you test that something is impossible?
- What does least privilege look like for a database user?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
