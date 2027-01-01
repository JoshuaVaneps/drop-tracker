---
name: ask
description: Handle a question the docs may not answer, such as scope, permission to use a source, spending, publishing or a rule. Look first; if the answer is Joshua's to give, record it instead of guessing.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Ask instead of guessing

1. Look first: the brief, `docs/plan/CHANGES.md`, the plan section, `method/rules.json`, `method/adr/`, and the other `work/*/questions.md`.
2. If the docs answer it, answer with the file and line, and stop.
3. If it is ordinary development (a name, a file's place, two equal ways to write something), decide it yourself.
4. Otherwise add it to `work/<id>/questions.md`:

```markdown
## Q3: Should a paused monitor keep its next due time?

Asked: 2027-01-14. Blocks: the pause route only.
What I found: section 8 step 6 covers failures, not pauses.
Options: keep it (scans at once on resume), or reset it (waits a full interval).
I suggest: reset it, because it never exceeds the approved cadence.
Answer:
```

5. If Joshua is in the conversation, ask there too, briefly. Write the reply under `Answer:` with the date.
6. Carry on with whatever the question does not block, and list open questions in the handoff.

Never put personal details, prices from a bill or a retailer's letter in the question. The repo is public; point to `private/`.
