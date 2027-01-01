# P2-02 Roles and row-level security

Status: in-progress
Capstones: BE-01
Read: `docs/plan/05-database-identity.md` (query checklist, actor table), `docs/plan/11-security.md`

## Goal

A forgotten `where user_id = ...` returns nothing instead of someone else's data.

## Build

- Separate roles for migrating, the API and the worker. None of the app roles owns a table or can bypass row security.
- Row-level security on every table with a user, with nothing allowed by default.
- `withActor(db, actor, fn)` in `packages/db`: opens a transaction, sets the user for that transaction only, and runs `fn`.
- Grants for the worker limited to the tables it needs.

## Prove

| Criterion                                                              | Test or command                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------ |
| SCN-29: the app role cannot read, change or delete another user's rows | Integration tests with two users, for each table |
| SCN-30: a rule cannot use another user's channel                       | Integration test                                 |
| A query outside `withActor()` sees no user rows                        | Integration test                                 |
| The user does not leak to the next query on a reused connection        | Integration test with a pool of one              |
| App roles are not owners and cannot bypass row security                | Test that reads `pg_roles`                       |

## Not in this slice

HTTP. Token checks (P2-03). Operator screens.

## Watch for

- Table owners skip row security unless it is forced. A test that connects as the owner proves nothing.
- `set_config(..., true)` lasts for one transaction. With `false`, the setting stays on the pooled connection.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete. The `security-reviewer` has read the diff.
