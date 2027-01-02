# P3-05 Announcement rules, and the tables for them

Status: in-progress
Capstones: FE-01, BE-01
Read: `method/adr/0010-announcements-are-not-stock.md`, `docs/plan/05-database-identity.md`, `work/scenarios.json`

## Goal

A pure function takes the announcements already known and the ones just read, and returns what changed. The database can hold the
result, and refuses a duplicate.

## Build

- In `packages/domain`: a pure comparison for announcements. No reading, no writing, no clock.
- A migration that only adds: the source mode `EMAIL`; event types for an announced drop, restock and sale; announcements; the
  messages already handled (id, time, outcome, parser version, never the text); the inbox's sync position and health.
- An event may now be about an announcement instead of a product, and a check makes sure it is exactly one of them.
- Rules can choose a retailer and kinds of event, so one rule covers a retailer's email and, later, its website.
- Grants and row security for everything new. Announcements are shared; rules stay private.

## Prove

| Criterion                                                          | Test or command                                 |
| ------------------------------------------------------------------ | ----------------------------------------------- |
| SCN-33, SCN-35 and SCN-38                                          | Unit tests, with builders in `packages/testing` |
| Comparing the same announcements twice gives no second event       | Unit test with cases generated at random        |
| The database refuses a second copy of a message or an announcement | Integration test                                |
| The migration keeps the rows P2 could store                        | Integration test on a filled database           |
| No column holds the text of an email                               | Review, and the schema test                     |

## Not in this slice

Matching rules to events, or deliveries (P4-03). SCN-43 moved there after review: joining an email with a website here would hide
news from people who asked for only one of them. Reading the inbox on a schedule (P4-05).

## Watch for

- Joshua may prefer to hear about a changed release date. The brief assumes yes: one alert for a changed date, none for a
  reminder.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete. The `security-reviewer` has read the diff.
