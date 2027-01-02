# P3-02 Event rules for product pages

Status: in-progress
Capstones: FE-01
Read: `docs/plan/07-monitoring.md` (event rules and idempotency), `work/scenarios.json`

## Goal

This is the website path: built and tested on fakes, and not in use until a retailer approves. Comes after P3-05.

A pure function takes the known state, a scan and the time, and returns the new state and the events. False alerts are
worse than late ones, so doubt never becomes an event.

## Build

- `compareScan(scan, known, settings)` in `packages/domain`: no reading, no writing, no clock. The time is the one of the scan, because
  that is when the page said it.
- The freshness limit for an out-of-stock state, as a setting passed in.
- Builders in `packages/testing` for scans, so each test shows only what matters. A known state is made by comparing earlier scans, so
  no test starts from a state that could not exist.

## Prove

SCN-01 to SCN-13, one named test or more for each. Also: applying the same scan twice gives no second event, for scans
generated at random.

## Not in this slice

Matching rules to events, or deliveries (P4-03). Database code.

## Watch for

- A variant keeps its last **confirmed** state separately from its last seen one (DATA-2).
- A partial scan may add products. It may never take anything away.

## Done when

SCN-01 to SCN-13 are `built`, and `learning.md` and `evidence.md` are complete.
