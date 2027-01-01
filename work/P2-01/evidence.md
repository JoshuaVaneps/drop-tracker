# Evidence for P2-01

| Criterion                                                               | Test or command                                                                       | Commit  | CI run                                                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| Migrations build an empty database, and running them again does nothing | `schema.int.test.ts`, "BE-01 migrations have nothing left to do"                      | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| The schema file and the migrations agree                                | `schema.int.test.ts`, "BE-01 migrations build exactly what the schema file describes" | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| A duplicate product, variant, event key or delivery is refused          | `schema.int.test.ts`, "BE-01 the database refuses a duplicate"                        | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| The checks and partial indexes are exactly the reviewed ones            | `schema.int.test.ts`, "BE-01 migrations create ..." (two tests)                       | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| Bad values are refused: prices, currencies, intervals, leases, events   | `schema.int.test.ts`, "BE-01 the database refuses bad values"                         | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| Money is an integer, and every time has a time zone                     | `schema.int.test.ts`, "BE-01 column types"                                            | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| A rule, delivery or test message cannot use another person's channel    | `schema.int.test.ts`, SCN-30                                                          | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |
| The status page still works                                             | `tests/e2e/first-path.spec.ts`                                                        | 3b47abc | [PR 3 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53100161196) |

Added with the second migration, `schema_gaps`. Commit 470bb0e, [PR 6 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53102753062):

| Criterion                                                                                 | Test or command                                                                                                          |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| An event names a product of its shop, a color of that product and a variant of that color | `schema.int.test.ts`, "BE-01 rows that belong together"                                                                  |
| Waiting work always has a time                                                            | `schema.int.test.ts`, "never due" (two tests) and "a new delivery is due"                                                |
| One address in different letter case is one channel                                       | `schema.int.test.ts`, "monitor, source, shop, channel or person"                                                         |
| Deleting an operator keeps their manual scans                                             | `schema.int.test.ts`, "deleting a person removes what is theirs"                                                         |
| A server that never answers is reported as down, and holds one connection                 | `index.int.test.ts`, "P1-01 a server that ..." (two tests)                                                               |
| Rows stored under the first migration are repaired by the second                          | By hand, on a local database given two deliveries and an enabled monitor with no time, and a restock event with no color |
| The health answer follows the database down and up again                                  | `index.int.test.ts`, "P1-01 the answer follows the database"                                                             |

## What this does not show

- One person being kept out of another's data. Every test here connects as the owner; that is P2-02.
- That an event names a monitor of its own shop. Nothing in the database checks it.
- An automatic test of upgrading a database that holds data. It was done once, by hand.
