---
name: learn
description: Teach Joshua what was built. Drafts a slice's learning.md from the real code, runs a lesson, or runs a milestone assessment. Use when a slice is finished, when asked to explain or teach something here, or when a milestone closes.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Learn

Three jobs. Pick the one asked for.

## Draft the learning document

Copy `work/templates/learning.md` to `work/<id>/learning.md`. Answer all seven questions from the code that was merged, linking to real files. Give specific alternatives and honest trade-offs. Question 5 needs a failure Joshua can cause on purpose, with the exact commands and what they will see. Question 7 lists interview questions **without answers**.

Leave "In my own words" empty. It is Joshua's, and an agent never writes, suggests or edits it.

## Teach

Start from what Joshua says they know. One idea at a time, with the project's own code as the example. Ask them to predict before you run something. Prefer a five-minute experiment to a long explanation. Finish with the one thing worth remembering.

These milestones deserve a longer session: P2 (database isolation), P4 (background work), P10 and P13 (Kubernetes), P12 (Terraform).

## Assess a milestone

1. Copy `work/templates/assessment.md` to `work/<Pn>/assessment.md`.
2. Ask five questions, **one at a time**, without notes: explain it, compare it with an alternative, predict what breaks, troubleshoot a symptom, and one hands-on fix.
3. Wait for each answer. Do not hint. Then say what was right, what was missing, and where to look.
4. Pass is four of five. Retry weak topics with new questions, not the same ones.
5. Save the questions, Joshua's answers and what was missed in `private/assessments/<Pn>.md`. That stays out of git.
6. In the public file, write only `Result: passed on YYYY-MM-DD`, once it is true. If Joshua chooses to waive it, write `Result: waived on YYYY-MM-DD`. Never decide either one for them.
