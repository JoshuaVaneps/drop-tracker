# What P3-05 taught

## 1. What did we implement?

The decision "is this news, or a reminder?", and the tables that remember it. `compareAnnouncement` in `packages/domain` takes one
announcement and those we know. It returns what to remember, and whether to tell anyone. Two migrations add announcements, the inbox
and the mails already handled.

## 2. Why this way?

- **The function only decides.** It does not read a clock, a mailbox or a database: it is given everything. So a test can play forty
  days of mail in a millisecond.
- **Five days from the first mail, not from the last.** Counted from the last, a shop that writes "New arrivals" every week would send
  one endless reminder, and we would tell you about the first drop only. Our first version said seven days, and a review showed that a weekly mail sent a
  minute early was then lost.
- **When in doubt, two alerts.** A wrong match hides a drop, and nobody notices what they were never told. A double alert is only
  annoying.
- **Of two dates that agree, the more exact one stays.** "Friday at 10" stays when the next mail says only "Friday".
- **Mail from before the inbox was connected is remembered silently.** Otherwise the first run would send months of alerts at once.
- **The database guards the same rules again.** Two jobs can read the same mail at the same moment, and each would think it is the
  first. Only the database sees both. One mail gives at most one announcement of each kind, so the second is refused.
- **Two migrations instead of one.** Postgres does not let you use a new value of a type in the transaction that adds it.
- **The inbox is hidden from the API.** It is someone's mailbox. The API can read announcements, but not which mails arrived.

## 3. What alternatives exist?

- Let the database find duplicates with one unique name per retailer. Simple, but next year's "Summer Sale" would be refused.
- Compare names by how similar they look. It finds more reminders, and hides real drops such as "Collection 2".
- Keep the text of every mail, and compare that. Simple, but it stores private mail for good.
- One table for products and announcements together. Fewer tables, but an email could then be taken for proof of stock.

## 4. What are the trade-offs?

- A reminder after more than five days gives a second alert, unless its release date is still ahead or was the day before.
- Two different drops with the same name give one alert when the second comes within five days, or before the first is out.
- The name stays as the first mail wrote it, even if a later one is better.
- Columns that are only sometimes filled need checks, and each check is one more thing to change later.

## 5. How would I troubleshoot it?

For a missing alert, find the announcement. `revision` says how many alerts it led to, and `first_announced_at` and
`last_announced_at` show which mails were joined. If
`revision` is 0, the mail was older than `connected_at`.

**Cause a failure on purpose.** In `packages/domain/src/compare.ts`, in `spanOf`, change `first + STILL_THE_SAME` to
`last + STILL_THE_SAME`. Guess how many alerts fifteen daily "New arrivals" will give, then run
`pnpm exec vitest run --project node packages/domain`. Undo it with `git restore packages/domain/src/compare.ts`.

## 6. What should I understand independently of this project?

- Pure functions, and why moving the clock and the database out makes code easy to test.
- Testing with random cases: you state what must always hold, and the computer looks for an exception.
- Why a check in code cannot stop two programs that act at the same moment, and a unique index can.
- How to change a database that is in use: add first, remove later.
- What NULL does in a check. "Unknown" passes, so a check must say when something has to be there.

## 7. What interview questions could come from it?

- How would you find duplicates when the data has no reliable id?
- Two workers process the same message at once. What can go wrong, and where do you stop it?
- How do you test a migration before it meets real data?
- What is the difference between a false positive and a false negative here, and which is worse?
- When does a rule belong in the database, and when in the code?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
