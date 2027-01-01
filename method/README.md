# How this repo keeps agents, and people, on track

`method/` is the source. Everything else that looks like configuration calls it or is copied from it.

| Part                   | What it is                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `rules.json`           | Every rule: id, files covered, reason, fix. Import and call bans are data here             |
| `check.mjs`, `checks/` | The automatic checks. `pnpm check`, the git hooks and CI all run these                     |
| `hooks/protect.mjs`    | Decides what is refused. **Fails closed**: if it breaks, the action is refused             |
| `hooks/context.mjs`    | Shows rules, status and briefs. **Fails open**: if it breaks, work continues with a notice |
| `hooks/adapters/`      | One small file per tool. It translates; it never decides                                   |
| `skills/`, `agents/`   | Written once. `sync.mjs` copies them to `.claude/`, `.agents/` and `.codex/`               |
| `testing.md`, `adr/`   | How tests are named and layered; decisions and their reasons                               |
| `tests/`               | Each check fed a known violation, and every hook case run through both tools               |

## Changing it

Joshua starts the session with `DT_METHOD_EDIT=1`, on a branch with no product code (METHOD-1). Change the source,
run `node method/sync.mjs`, add a test under `method/tests/`, and run `pnpm check`.

A new boundary usually needs only a `bans` entry in `rules.json`. A third tool needs one more adapter.

## What this does and does not guarantee

- **Hooks are guard rails.** A shell command can be written in ways no pattern recognizes. Codex runs a project's hooks
  only after they are trusted, and a hook that times out there can let the action through.
- **CI is the check that counts for code.** It judges authorship and separation with `main`'s copy of these files, so a
  pull request cannot loosen the check that judges it. It cannot stop someone holding Joshua's GitHub login from merging.
- **AWS is the check that counts for money.** See `docs/infra-approval.md`.
- `onFailure: "block"` in `.claude/settings.json` needs Claude Code 2.1.295 or later. Older versions ignore it, so
  the script also refuses on its own errors. Only a missing `node` or a timeout gets past that, on older versions.
