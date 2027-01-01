---
name: open-pr
description: Prepare and open a pull request with the template filled in. Use only when Joshua says the work is ready for one.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Open a pull request

1. Confirm Joshua has asked for it. Opening one publishes the work.
2. Run the `check` skill. Stop on a failure.
3. Have the `reviewer` agent read the diff. Give it the branch and the brief's path, not your reasoning. For auth, row-level security, fetching, IAM or CI, use `security-reviewer` as well. Fix what is right; answer what is not.
4. Read the whole diff yourself for anything private. The repo is public, and so is its history.
5. Update `learning.md`, `evidence.md` and `work/STATUS.md`.
6. Fill `.github/pull_request_template.md`. Title: `P2-01: what changed`. Say what was tested, what was not, and any warning or rule you challenge.
7. No tool credit anywhere (AUTHOR-1).
8. Push the branch, run `gh pr create`, and give Joshua the link. Watch CI, and fix failures on the branch.

Joshua merges. Do not merge, approve or change the repo's settings.
