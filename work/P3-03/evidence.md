# Evidence for P3-03

| Criterion                                                         | Test or command                                                                                                      | Commit  | CI run  |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------- | ------- |
| A failure is recorded, and changes nothing that is known (SCN-14) | `pages/scan-page.test.ts`: five failures, a later page that fails, and a comparison before and after                 | pending | pending |
| Delay or pause after a 429, a 403 or a timeout (SCN-15)           | `safe-fetch.test.ts` for what is read from the answer, `pages/scan-page.test.ts` for when to ask again               | pending | pending |
| A page that is not the listing is set aside (SCN-16)              | `pages/scan-page.test.ts`: robot check, broken, empty, other country, most products missing, new ids, one wrong item | pending | pending |
| No approval, no website (SCN-48)                                  | `pages/scan-page.test.ts`: nothing is requested. `schema.int.test.ts`: the database refuses it                       | pending | pending |
| Another host, a private address and cloud metadata are refused    | `safe-fetch.test.ts`: addresses, redirects, and 16 kinds of address that are not public                              | pending | pending |
| Too large, too slow or the wrong type is cut off                  | `safe-fetch.test.ts`, also for an answer without an end                                                              | pending | pending |
| No foreign address and no tracking code in an observation         | `pages/scan-page.test.ts`                                                                                            | pending | pending |
| A 304 means unchanged, not empty                                  | Both files                                                                                                           | pending | pending |

Paths are in `packages/adapters/src`, and `schema.int.test.ts` is in `packages/db`. The contract tests run for every adapter in their list, so a
later adapter joins by adding one line and a shop that speaks its language.

48 protections were broken on purpose, one at a time, and every break makes a test fail.

## What later slices need to know

- **P4-02:** `unchanged` confirms no stock. After many such answers "out of stock" is too old to make a restock news, so ask for the
  full page before `outOfStockFreshMs` runs out.
- **P4-02:** keep the products of the last accepted scan for `lastProductIds`. After a real change of most of a listing, a person must be
  able to accept it, or the source stays paused.
- **P4-02:** the small random delay between sources, and the limit for each host, are not here.
- **P4:** a monitor may only run while its source is active.

## What this does not show

- Any real website, and a real encrypted connection. Tests speak plain HTTP to this machine, and check what would be sent.
- A shop that needs JavaScript to show its list.
- A flood of new products beside the old ones. It is read as real, because the old ones are still there.
