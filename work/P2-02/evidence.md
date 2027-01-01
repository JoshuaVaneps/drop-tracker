# Evidence for P2-02

Commits and CI runs are added when the pull request has run. The tests are in `packages/db/src/access.int.test.ts`.

| Criterion                                                              | Test or command                                                                  | Commit | CI run |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------ | ------ |
| SCN-29: the app role cannot read, change or delete another user's rows | "SCN-29 the API's database role sees one person at a time", for all seven tables |        |        |
| SCN-30: a rule cannot use another user's channel                       | `schema.int.test.ts`, SCN-30                                                     |        |        |
| A query outside `withActor()` sees no user rows                        | "reading ... with no actor returns nothing", for all seven tables                |        |        |
| The user does not leak to the next query on a reused connection        | "leaves nothing behind for the next query on the same connection"                |        |        |
| App roles are not owners and cannot bypass row security                | "neither role is powerful, belongs to another role, or owns anything"            |        |        |
| Each role has exactly the grants it should                             | "the grants are exactly these"                                                   |        |        |

Five protections were also broken on purpose, one at a time. Four were noticed by the first version of the tests. The fifth,
two sign-in issuers that use the same subject id, was not, so a test was added that notices it.

## What this does not show

- Which events a person may see. Events are not private to one person; P5 decides by subscription.
- The same behavior on Amazon RDS, where the owner is not a superuser. That is checked in P12.
