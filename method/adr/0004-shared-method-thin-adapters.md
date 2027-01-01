# 0004 One set of agent rules, with a thin adapter per tool

Status: accepted, 2026-12-31. Rules: METHOD-1.

**Decision.** Rules, checks, hook decisions and skills live in `method/` as plain Node and Markdown. Claude Code and Codex each
get a small adapter that translates events, and generated copies of the skills.

**Why.** Changing or combining AI providers keeps every safeguard, and both tools give the same answer to the same action.

**Rejected.** Configuring each tool separately: the two would drift. Links instead of copies: unreliable on Windows.

**Cost.** A generation step, checked in CI. The tools differ, and Codex can let an action through if a hook times out, so CI has
to enforce the same rules.
