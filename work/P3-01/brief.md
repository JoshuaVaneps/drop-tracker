# P3-01 Typed observations and announcements, normalization and identity

Status: in-progress
Capstones: FE-01
Read: `docs/plan/07-monitoring.md` (adapter interface and normalization), `docs/plan/18-capstones.md` (FE-01),
`method/adr/0010-announcements-are-not-stock.md`

## Goal

Retailer data enters the system through one strict, typed door, whether it came from an email or a page, and the same item always
gets the same identity.

## Build

In `packages/domain`, extending `observation.ts`:

- An announcement: kind (drop, restock, sale), retailer, name, release date with how exact it is, the words the date came from,
  and the product address if the mail names one.
- Prices to integer minor units without floating point; unknown currencies refused.
- Canonical product addresses with tracking parameters removed.
- Durable event keys for products, colors, restocks and announcements, safe when an id contains a separator.
- A generic result type for every source, and a documented public API.

## Prove

| Criterion                                                            | Test or command                          |
| -------------------------------------------------------------------- | ---------------------------------------- |
| No `any`, strict compiler settings                                   | `pnpm typecheck`, `pnpm lint`, `ARCH-4`  |
| Prices convert exactly, including zero- and three-decimal currencies | `FE-01` tables of cases                  |
| Two different ids never give the same key                            | `FE-01` tests with separators inside ids |
| A release date cannot claim to be more exact than it is              | `FE-01` schema tests                     |
| Bad input is refused with a reason a person can act on               | `FE-01` schema tests                     |

## Not in this slice

Reading emails (P3-04). Comparing (P3-05, P3-02). Fetching (P3-03). Guessing a product's identity from its title: without a stable
id, a page source is unsupported, and an email gives an announcement only.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete.
