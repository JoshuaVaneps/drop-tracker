# Evidence for P3-02

All tests are in `packages/domain/src/compare-scan.test.ts`, and each name starts with its scenario.

| Criterion                                                               | Test or command                                                                       | Commit  | CI run  |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------- | ------- |
| The first complete scan is a silent baseline (SCN-01)                   | Five tests, also for partial, empty and late scans                                    | pending | pending |
| The same page again changes nothing but the time (SCN-02)               | One test                                                                              | pending | pending |
| A new product or color is news once (SCN-03, SCN-06, SCN-07)            | Eight tests                                                                           | pending | pending |
| Only confirmed stock makes a restock (SCN-04, SCN-05, SCN-10 to SCN-12) | Ten tests                                                                             | pending | pending |
| Other details are no news (SCN-08)                                      | Two tests                                                                             | pending | pending |
| Missing or partial takes nothing away (SCN-09)                          | Three tests                                                                           | pending | pending |
| A product known from another source is no news (SCN-13)                 | Two tests                                                                             | pending | pending |
| The same scan twice gives no second event                               | 300 random histories of twelve scans, each scan read twice and then all of them again | pending | pending |

The random test also remembers stock in its own, simpler way, and checks every restock against that.

34 rules were broken on purpose, one at a time. Three breaks went unnoticed at first and got a test. Now every break makes a test
fail.

## What later slices need to know

- **P3-03:** `complete` must be false when a page was cut off, and a source that is always cut off never alerts. When a retailer changes
  its ids, every product looks new. So a sudden flood of new products has to be set aside, like a sudden empty page (SCN-16).
- **P4-02:** pass about two and a half intervals as `outOfStockFreshMs`. The plan's two intervals would fail by a few seconds after one
  missed scan.
- **P4-03:** `isListedHere` is a row in `monitor_seen`. Write one only when it is true, and not for a partial scan. A color without an id
  has `null` here and needs a fixed value in the database, such as an empty text. `label` can be missing, and the column cannot.
- **P4-03:** lock the products of the retailer while comparing, because two sources share them.

## What this does not show

- Any real page. The adapter for the fake retailer is P3-03.
- Two pages of one retailer that keep disagreeing about the same size. Each change would count as a real one.
- The speed for a very large catalog.
