# P1-01 Repo, agent setup, checks and skeleton

Status: in-progress
Capstones: none directly
Read: `docs/plan/03-repository.md`, `docs/plan/04-dependencies.md`, `docs/plan/CHANGES.md`

## Goal

A thin path from a web page through the API to Postgres, a worker connected to the queue, and the checks that keep every
later slice honest.

## Prove

| Criterion                                                                                | Test or command                                                 |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| The dependency set installs, builds and starts, with no open high-severity vulnerability | `pnpm verify-deps`, recorded in `docs/dependencies.md`          |
| A web page shows a status that came from Postgres through the API                        | `tests/e2e/first-path.spec.ts`                                  |
| Each check catches a real violation                                                      | `method/tests/checks.test.mjs`, `method/tests/history.test.mjs` |
| Both agent tools get the same answer from the hooks                                      | `method/tests/hooks.test.mjs`                                   |
| CI runs everything on every push                                                         | `.github/workflows/ci.yml`                                      |

## Not in this slice

Tables, sign-in, scanning, email, cloud.

## Done when

CI is green on `main`, a pull request has gone through the whole path, and `learning.md` is complete.
