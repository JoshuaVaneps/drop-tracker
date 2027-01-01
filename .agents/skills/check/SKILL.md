---
name: check
description: Run the repo's checks and explain each failure by its rule and fix. Use before every push, before a pull request, and whenever a check or CI run fails.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Check the work

1. Run `pnpm check`. If the change touches the database, an app's start-up, a build or a page, run `pnpm check:all` too; it needs `pnpm services:up`.
2. For each failure, read the whole message. Rule failures name the rule, the place and the fix; the reason is in `method/rules.json`.
3. Fix the cause. Never delete, skip or loosen a test or a check to get a pass, and never use `--no-verify`.
4. Rerun what failed, then `pnpm check` once more.
5. Report plainly: what passed, what failed with its output, and what was not run and why. A warning is explained in the pull request.

For a CI failure, read the log with `gh run view --log-failed`, then reproduce it locally before changing anything.

If a check looks wrong, do not work around it. Explain why, and raise it with the `ask` skill: `method/` is changed only by Joshua's decision.
