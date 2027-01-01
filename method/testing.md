# Testing

## Names

Every test carries the id of what it proves, on the test or on the `describe` around it (TEST-1):

| Id                 | Proves                                        |
| ------------------ | --------------------------------------------- |
| `FE-01` to `DO-02` | A capstone, from `docs/capstones/matrix.json` |
| `SCN-01` and up    | A scenario, from `work/scenarios.json`        |
| `ARCH-3`, `DATA-2` | A rule                                        |
| `S01`              | A fake behaves as its contract says           |
| `P1-01`            | A work item's own criterion                   |

Evidence is generated from these names, so the rest of the name says what is true: `SCN-04 unknown to in stock is not a restock`.

## Layers

| Layer              | File                      | Runs with               | Needs              |
| ------------------ | ------------------------- | ----------------------- | ------------------ |
| Unit and component | `*.test.ts`, `*.test.tsx` | `pnpm test`             | Nothing            |
| Integration        | `*.int.test.ts`           | `pnpm test:integration` | `pnpm services:up` |
| Browser            | `tests/e2e/*.spec.ts`     | `pnpm test:e2e`         | `pnpm services:up` |
| Method             | `method/tests/*.test.mjs` | `pnpm test:method`      | Nothing            |

## Habits

- Use the lowest layer that can prove the claim. Database constraints and row-level security need a real Postgres.
- Test through the public function or route, not the internals.
- Pass the time in. No test sleeps or depends on the date.
- Sample data is invented and comes from `packages/testing` (TEST-2). No test contacts a retailer (SRC-1).
- When a bug is fixed, the test that would have caught it comes first.
- A flaky test is a bug in the test or the code. It is fixed, not retried until green.
