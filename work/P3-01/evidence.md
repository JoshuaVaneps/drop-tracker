# Evidence for P3-01

The tests are in `packages/domain/src`: `values.test.ts`, `keys.test.ts` and `sources.test.ts`.

| Criterion                                                            | Test or command                                                                                     | Commit  | CI run                                                                            |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| No `any`, strict compiler settings                                   | `pnpm typecheck`, `pnpm lint`, rule ARCH-4                                                          | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| Exported types, interfaces and generics, documented                  | "one result type serves every source"; "the README names everything the package exports"            | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| Prices convert exactly, including zero- and three-decimal currencies | "a price becomes a whole number of the smallest unit"                                               | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| One product has one address, on the retailer's own hosts             | "one product has one address"                                                                       | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| Two different ids never give the same key                            | "two different ids never give the same key", for 24,025 pairs made from separators and encoded text | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| A release date cannot claim to be more exact than it is              | "a release date says how exact it is, and no more"                                                  | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |
| Bad input is refused with a reason a person can act on               | "refuse ..." tables, and "a reason names the field, never repeats the data, and stays short"        | 00d2b1d | [PR 9 run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53182039648) |

48 protections were also broken on purpose, one at a time, and each break made at least one test fail. They cover the key parts, the
host, scheme, port and tracking rules, decimals and price limits, text and id limits, invisible characters, the exactness of dates,
stock conflicts, completeness, and what a reason may say.

An independent review then tried real inputs. It found padding characters from emails that were not removed, two different names
taken for one, text the database would refuse, and a reason that repeated the data. Each got a test that failed before its fix.

## What this does not show

- That a reader uses `canonicalAddress`. Only the reader knows its retailer's hosts, so P3-03 and P3-04 must prove it.
- Real Fabletics or Aniqi data passing through. The readers come in P3-04.
- The keys stopping a second alert. The database does that, in P4-03.
