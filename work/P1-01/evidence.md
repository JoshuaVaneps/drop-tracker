# Evidence for P1-01

| Criterion                                                                                | Test or command                                                                                        | Commit  | CI run                                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------- |
| The dependency set installs, builds and starts, with no open high-severity vulnerability | `pnpm verify-deps`, results in `docs/dependencies.md`; the `audit` job repeats the vulnerability check | 7e6f963 | [first run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53096451249) |
| A web page shows a status that came from Postgres through the API                        | `tests/e2e/first-path.spec.ts`                                                                         | 7e6f963 | [first run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53096451249) |
| Each check catches a real violation                                                      | `method/tests/checks.test.mjs`, `method/tests/history.test.mjs`                                        | 7e6f963 | [first run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53096451249) |
| Both agent tools get the same answer from the hooks                                      | `method/tests/hooks.test.mjs`                                                                          | 7e6f963 | [first run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53096451249) |
| CI runs everything on every push to `main` and every pull request                        | `.github/workflows/ci.yml`                                                                             | 7e6f963 | [first run](https://github.com/JoshuaVaneps/drop-tracker/actions/runs/53096451249) |

Also done by hand before publishing, on 31 December 2026 and 1 January 2027:

- A fresh clone passed `pnpm check:all`.
- Ten rule violations and eleven type errors, planted in a throwaway clone, were all reported.
- A second worktree ran its services, builds and browser test beside the first copy.
- A new Claude Code session, given only this repo, named the right next step and limits.
- In another, edits to `method/rules.json` were refused through Edit, Bash and PowerShell.

## What this does not show

- The hooks in a real Codex session. They are tested with sample input only.
- Control from a phone. Joshua has still to try it.
- Anything about scanning, accounts, email or the cloud. None of that exists yet.
