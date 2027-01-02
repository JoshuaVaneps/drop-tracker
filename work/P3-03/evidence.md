# Evidence for P3-03

| Criterion                                                         | Test or command                                                                                                                                                  | Commit    | CI run                                                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| A failure is recorded, and changes nothing that is known (SCN-14) | `pages/scan-page.test.ts`: five failures, a later page that fails, and a comparison before and after                                                             | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| Delay or pause after a 429, a 403 or a timeout (SCN-15)           | `safe-fetch.test.ts` for what is read from the answer, `pages/scan-page.test.ts` for when to ask again, and that one failure does not hide the next restock      | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| A page that is not the listing is set aside (SCN-16)              | `pages/scan-page.test.ts`: robot check, broken, empty or nearly, other country or currency, most entries missing, new ids for products or colors, one wrong item | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| No approval, no website (SCN-48)                                  | `pages/scan-page.test.ts`: nothing is requested. `schema.int.test.ts`: the database refuses it                                                                   | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| Another host, a private address and cloud metadata are refused    | `safe-fetch.test.ts`: addresses, redirects, and 16 kinds of address that are not public                                                                          | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| Too large, too slow or the wrong type is cut off                  | `safe-fetch.test.ts`, also for an answer without an end                                                                                                          | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| No foreign address and no tracking code in an observation         | `pages/scan-page.test.ts`                                                                                                                                        | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |
| A 304 means unchanged, not empty                                  | Both files                                                                                                                                                       | `4dd95d8` | [53246114287](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53246114287) |

Paths are in `packages/adapters/src`, and `schema.int.test.ts` is in `packages/db`. The contract tests run for every adapter in their list, so a
later adapter joins by adding its entry: a shop with the same controls, what its first product has to become, and a page built to be slow.

65 protections were broken on purpose, one at a time, and every break makes a test fail.

Two independent reviews, one of them for security, then found faults that are fixed and have tests. The worst: an answer with status 101 made
the fetch wait for ever, a page of 84 KB could stop the program for almost a minute, one failed scan hid the next restock, and new color ids
looked like news. No way around the address checks was found.
Both then looked at the fixes, and found six smaller faults, which are fixed too.

## What later slices need to know

- **P4-02:** `unchanged` confirms no stock. After many such answers "out of stock" is too old to make a restock news, so ask for the
  full page before `outOfStockFreshMs` runs out.
- **P4-02:** keep `entries` of the last accepted scan for `lastEntries`. After a real change of most of a listing, a person must be
  able to accept it, or the source stays paused.
- **P4-02:** count failures in a row, and among them the doubtful scans in a row. A scan that we stopped ourselves counts as neither.
- **P4-02:** the small random delay between sources, and the limit for each host, are not here.
- **P4-02:** two failures in a row still make "out of stock" too old, so a restock during that time is not told.
- **P4:** a monitor may only run while its source is active.

## What this does not show

- Any real website, and a real encrypted connection. Tests speak plain HTTP to this machine, and check what would be sent.
- A shop that needs JavaScript to show its list.
- A change between two pages that leaves the number of entries the same. One product can then be missed, and be told as new by the next scan.
- A limit on how long an adapter may think. The two known slow pages are refused quickly. Running adapters in a worker thread that can be stopped would be
  stronger, and is worth deciding before the first real website.
- A shop that changes half of its product ids, and half of the colors of the rest, between two scans. That is still read as news.
- A product that stays but loses most of its many colors can have a healthy listing set aside. That gives no false alert, and a person has to look.
- A flood of new products beside the old ones. It is read as real, because the old ones are still there.
