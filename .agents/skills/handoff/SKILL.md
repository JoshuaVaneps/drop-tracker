---
name: handoff
description: End a session so the next one can resume without this conversation, in either tool. Use when stopping, when context is running low, or when switching between Claude Code and Codex.
---
<!-- Generated from method/ by method/sync.mjs. Edit the source, not this copy. -->

# Hand off

Rewrite `work/STATUS.md`. It is a snapshot, not a log; keep it under 60 lines.

- **Now**: branch, work item, and whether everything is committed.
- **Done**: what works, with the check that showed it.
- **Next**: the first concrete step, with the file to open.
- **Blocked**: open questions, and what they block.
- **Surprises**: what the next session would otherwise lose time on.

Update the brief's status if it changed. Commit on the branch if Joshua commits as they go; otherwise say what is uncommitted. Do not claim a check passed unless it ran in this session.
