---
name: add-dependency
description: Add or upgrade a package safely, by proving the whole set before the lockfile changes. Use before any pnpm add, any version change, or when an audit reports a vulnerability.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Add or upgrade a dependency

1. Ask whether it is needed. Node, the platform and what is already installed come first.
2. If it is already in `docs/dependencies.json` with a `verified` entry, add that exact version to the workspace that uses it, run `pnpm install`, and go to step 6.
3. Otherwise add it to `docs/dependencies.json`: exact version, phase, and which test app proves it (`proveIn`). At least 7 days old, not deprecated.
4. Make `scripts/verify-deps.mjs` import it in that test app, so the gate really loads it.
5. Run `pnpm verify-deps`. It takes several minutes and needs Docker. Every check must pass. A new install script stays blocked unless the package cannot work without it. An accepted advisory needs a reason and a revisit date; a high or critical one is Joshua's decision.
6. Install with the exact version, run `pnpm check:all`, and commit `docs/dependencies.*`, the manifest and the lockfile together.

An upgrade is its own work item. `scripts/verify-deps.mjs` is a method file, so step 4 goes in its own pull request (METHOD-1).
