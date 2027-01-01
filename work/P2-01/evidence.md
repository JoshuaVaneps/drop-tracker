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

## What this does not show

- One person being kept out of another's data. Every test here connects as the owner; that is P2-02.
- Upgrading a database that already holds data. This is the first migration.
