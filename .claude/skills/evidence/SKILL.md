---
name: evidence
description: Record proof for the capstones. Fills a slice's evidence.md and updates the capstone matrix from test names, commits and CI runs. Use when a slice is finished or when asked about capstone progress.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Record evidence

1. Run `node scripts/evidence.mjs <id>`. It lists the tests carrying each capstone, scenario and rule id.
2. Fill `work/<id>/evidence.md` from `work/templates/evidence.md`: criterion, test or command, commit, and CI run link.
3. In `docs/capstones/matrix.json`, update only the criteria this work really proves. `verified` needs a merged commit and a link to proof (EVID-1). Use `in-progress` for anything partial.
4. Only Joshua sets `accepted`, after an assessor's review.
5. Set scenarios in `work/scenarios.json` to `built` when a named test proves them.
6. Run `node scripts/evidence.mjs --matrix` to rebuild `docs/capstones/matrix.md`.

Say what the evidence does not show: fake data, lab numbers, a proposal rather than a deployment.
