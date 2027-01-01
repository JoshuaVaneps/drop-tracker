# Working from a phone

Claude Code keeps running on the PC, with its files, Docker and checks. The Claude app on the phone is the screen.

## Set up once

1. On the PC, sign in to Claude Code with the claude.ai account the phone uses. An API key does not work for this.
2. Run `claude` once in this folder and accept the question about trusting it. Until then, the permissions this repo
   allows in advance are ignored. Type `/exit` to leave.
3. In Windows, open **Settings > System > Power** and stop the PC sleeping while it is plugged in.

## Use it

1. On the PC, open a terminal in this folder and run `pnpm phone`. Leave the window open.
2. On the phone, open the Claude app and its **Code** tab, or press the spacebar on the PC and scan the QR code.
3. Ask "what's next?". The answer should come from `work/STATUS.md`.

Each new session works in its own copy of the repo (a worktree) with its own ports, so sessions do not collide. Run
`pnpm install` first in a new one.

## Good to know

- Permission requests appear on the phone. Read them as you would on the PC.
- Rules, hooks and CI cannot be changed from a phone session (METHOD-1).
- It stops when the PC sleeps, goes offline or the window closes.
- AWS approvals are made in AWS, by Joshua, with MFA. Never through Claude.
- Stop it with Ctrl+C on the PC when you do not need it.
