# P3-01 Typed observations, normalization and identity

Status: planned
Capstones: FE-01
Read: `docs/plan/07-monitoring.md` (adapter interface and normalization), `docs/plan/18-capstones.md` (FE-01)

## Goal

Retailer data enters the system through one strict, typed door, and the same item always gets the same identity.

## Build

In `packages/domain`, extending `observation.ts`:

- Prices to integer minor units without floating point; unknown currencies refused.
- Canonical product addresses with tracking parameters removed.
- Durable event keys for products, colors and restocks, safe when an id contains a separator.
- A generic result type for scans, and a documented public API.

## Prove

| Criterion                                                            | Test or command                          |
| -------------------------------------------------------------------- | ---------------------------------------- |
| No `any`, strict compiler settings                                   | `pnpm typecheck`, `pnpm lint`, `ARCH-4`  |
| Prices convert exactly, including zero- and three-decimal currencies | `FE-01` tables of cases                  |
| Two different ids never give the same key                            | `FE-01` tests with separators inside ids |
| Bad input is refused with a reason a person can act on               | `FE-01` schema tests                     |

## Not in this slice

Comparing scans (P3-02). Fetching (P3-03). Guessing identity from a product's title: if a source has no stable id, it is
unsupported.

## Done when

The table above passes in CI, and `learning.md` and `evidence.md` are complete.
