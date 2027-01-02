# P3-03 Safe fetching and the fake retailer's adapter

Status: in-progress
Capstones: FE-01
Read: `docs/plan/07-monitoring.md` (fetch pipeline), `docs/plan/11-security.md`, `method/adr/0006-current-html-parsers.md`

## Goal

This is the website path: built and tested on fakes, and not in use until a retailer approves. Comes last in P3.

One adapter reads the fake retailer from page to observations, through a fetch function that cannot be sent anywhere else.

## Build

- `packages/adapters/src/safe-fetch.ts`: allowed hosts and paths only, redirects and resolved addresses checked, limits on
  size, type, time and pages, conditional requests, and no retry of its own.
- An adapter for the fake retailer in `src/sources/fake-retailer/`, with its own README.
- Product addresses only through `canonicalAddress`, with the hosts on the retailer's record.
- Website sources that cannot be switched on without a recorded approval.
- The gate between parsing and use: page signature, minimum count, sudden drop, locale.
- A contract test suite that any later adapter must also pass.

## Prove

| Criterion                                                                            | Test or command                                          |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| SCN-14, SCN-15, SCN-16 and SCN-48                                                    | Contract tests against the fake retailer's failure modes |
| A redirect to another host, a private address or a cloud metadata address is refused | `ARCH-3` tests                                           |
| An oversized, slow or wrongly typed response is cut off                              | `ARCH-3` tests                                           |
| An address on another host, or with a tracking code, never reaches an observation    | Contract test                                            |
| A 304 means unchanged, not empty                                                     | Contract test                                            |

## Not in this slice

Any live retailer (SRC-1). A browser-based fetcher. Schedules (P4).

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete. The `security-reviewer` has read the diff.
