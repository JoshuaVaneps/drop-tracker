---
name: work
description: Turn a work item into a short plan before writing code. Use when starting, planning or scoping an item such as P2-01, or when asked "what's next?" and the answer is to begin it.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Plan a work item

1. Read `work/STATUS.md` and `work/<id>/brief.md`. Without an id, take the next item STATUS names.
2. Read the plan sections the brief lists, and `docs/plan/CHANGES.md` for those sections. Not the whole plan.
3. Read the rules for the files you expect to touch, in `method/rules.json`, and any answered questions in `work/<id>/questions.md`.
4. Look at the code that is already there. Reuse before adding.
5. Write the plan, in the conversation, in under a page:
   - what will be true when this is done, one line per criterion;
   - the files to add or change;
   - the test that proves each criterion, with its full name and id;
   - dependencies to add (`add-dependency` skill), if any;
   - what is unclear, and whether it blocks the work.
6. If something is Joshua's to decide, use the `ask` skill. Settle ordinary development choices yourself.
7. Check that the branch is named after the item. Set the brief's status to `in-progress`.

If the item will not fit in one reviewable pull request, propose a split instead of starting.
