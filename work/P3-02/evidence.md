# Evidence for P3-02

All tests are in `packages/domain/src/compare-scan.test.ts`, and each name starts with its scenario or rule.

| Criterion                                                                | Test or command                                                                       | Commit    | CI run                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| The first complete scan is a silent baseline (SCN-01)                    | Five tests, also for partial, empty and late scans                                    | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| The same page again changes nothing but the time (SCN-02)                | One test                                                                              | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| A new product or color is news once (SCN-03, SCN-06, SCN-07)             | Nine tests                                                                            | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| Only confirmed stock makes a restock (SCN-04, SCN-05, SCN-10 to SCN-12)  | Ten tests                                                                             | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| Other details are no news (SCN-08)                                       | Two tests                                                                             | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| Missing or partial takes nothing away (SCN-09)                           | Three tests                                                                           | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| Two pages that share what is known, neither silencing the other (SCN-13) | Eleven tests, and 600 random histories of two pages                                   | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |
| The same scan twice gives no second event                                | 300 random histories of twelve scans, each scan read twice and then all of them again | `c251bfe` | [53240885947](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53240885947) |

Both random tests also remember stock in their own, simpler way. With two pages, every restock that should be told is, and no other.

38 rules were broken on purpose, one at a time, and every break makes a test fail.

An independent review then found six mistakes. Five were about two pages of one retailer, which no test had tried, and one was about a
scan that is read late. A second look showed that one of the fixes gave false alerts itself, so it was replaced. Each has a test.

## What later slices need to know

- **P3-03:** `complete` must be false when a page was cut off, and a source that is always cut off never alerts. When a retailer changes
  its ids, every product looks new. So a sudden flood of new products has to be set aside, like a sudden empty page (SCN-16).
- **P4-02:** pass about two and a half intervals as `outOfStockFreshMs`. The plan's two intervals would fail by a few seconds after one
  missed scan.
- **P4-03:** `isListedHere` is a `COLORWAY` row in `monitor_seen`. Write one only when it is true. A color without an id
  has `null` here and needs a fixed value in the database, such as an empty text. `label` can be missing, and the column cannot.
- **P4-03:** lock the products of the retailer while comparing, because two sources share them.

## What this does not show

- Any real page. The adapter for the fake retailer is P3-03.
- Two pages of one retailer that keep disagreeing about the same size. Each change counts as a real one, so this would alert again and
  again. P4-03 has to stop that before a second page of a retailer is switched on.
- A color that is first listed without an id, beside others that have one, and gets its id later. It is told as new.
- The speed for a very large catalog.
