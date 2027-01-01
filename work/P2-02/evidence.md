# Evidence for P2-02

The tests are in `packages/db/src/access.int.test.ts`.

| Criterion                                                              | Test or command                                                                  | Commit  | CI run                                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| SCN-29: the app role cannot read, change or delete another user's rows | "SCN-29 the API's database role sees one person at a time", for all seven tables | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| SCN-30: a rule cannot use another user's channel                       | `schema.int.test.ts`, SCN-30                                                     | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| A query outside `withActor()` sees no user rows                        | "reading ... with no actor returns nothing", for all seven tables                | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| The user does not leak to the next query on a reused connection        | "leaves nothing behind for the next query on the same connection"                | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| App roles are not owners and cannot bypass row security                | "neither role is powerful, belongs to another role, or owns anything"            | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| Each role has exactly the grants it should                             | "the grants are exactly these"                                                   | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| A hanging query does not leave its person on the connection            | "a query that hangs is stopped, and its connection goes back clean"              | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |
| Only an operator can ask for a scan, in the database too               | "only an operator can ask for a scan, or see those they asked for"               | c934174 | [PR 4 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53101215607) |

These were also broken on purpose, one at a time: the one-transaction limit on the user id, the policy on watch rules, row
security on attempts, the closed `verified_at` column, and the issuer in the profile policy. The last one was not noticed at
first, so a test was added.

Two independent reviews then found a leak between people after a query that hangs, untested worker policies, and requests the
API could forge. Each got a test that failed before its fix.

## What this does not show

- Which events a person may see. Events are not private to one person; P5 decides by subscription.
- The same behavior on Amazon RDS, where the owner is not a superuser. That is checked in P12.
