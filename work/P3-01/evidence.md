# Evidence for P3-01

The tests are in `packages/domain/src`: `values.test.ts`, `keys.test.ts` and `sources.test.ts`.

| Criterion                                                            | Test or command                                                                                     | Commit  | CI run  |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- | ------- |
| No `any`, strict compiler settings                                   | `pnpm typecheck`, `pnpm lint`, rule ARCH-4                                                          | pending | pending |
| Exported types, interfaces and generics, documented                  | "one result type serves every source"; "the README names everything the package exports"            | pending | pending |
| Prices convert exactly, including zero- and three-decimal currencies | "a price becomes a whole number of the smallest unit"                                               | pending | pending |
| One product has one address, on the retailer's own hosts             | "one product has one address"                                                                       | pending | pending |
| Two different ids never give the same key                            | "two different ids never give the same key", for 24,025 pairs made from separators and encoded text | pending | pending |
| A release date cannot claim to be more exact than it is              | "a release date says how exact it is, and no more"                                                  | pending | pending |
| Bad input is refused with a reason a person can act on               | "refuse ..." tables, and "a reason names the field, never repeats the data, and stays short"        | pending | pending |

22 protections were also broken on purpose, one at a time. Every break made at least one test fail.

## What this does not show

- Real Fabletics or Aniqi data passing through. The readers come in P3-04.
- The keys stopping a second alert. The database does that, in P4-03.
