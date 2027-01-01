# What P1-01 taught

## 1. What did we implement?

A workspace with four apps and four shared packages, all in TypeScript. The web page (`apps/web/app/page.tsx`) asks the
API for its status from the server. The API (`apps/api/src/app.ts`) runs one query through `packages/db` and answers. The
worker (`apps/worker/src/main.ts`) connects to Postgres and Valkey and reports its health. Around them sit rules as data
(`method/rules.json`), checks that enforce them (`method/checks/`), and hooks that show AI agents the right rule at the
right time (`method/hooks/`).

## 2. Why this way?

- **A thin path first.** Connecting everything while it does almost nothing puts integration problems at the start, when
  there is little code to search.
- **Two health endpoints.** `/healthz` says the process is alive; `/readyz` says it can do its job. Kubernetes restarts
  on the first and stops sending traffic on the second. Mixing them up restarts healthy apps when a database is slow.
- **Rules as data.** A new boundary is a few lines in `rules.json`, not new checking code.
- **One status contract.** `packages/domain` defines the response once; the API produces it and both frontends read it.

## 3. What alternatives exist?

- One Next.js app with route handlers instead of a separate API. Less to run, but one capstone needs a standalone Express
  API, and the worker needs the same rules without a web framework (ADR 0001).
- npm or Yarn instead of pnpm. pnpm refuses imports a package has not declared, which keeps the boundaries real.
- Nx or Turborepo. Useful when builds get slow. TypeScript project references are enough for now.
- Separate repos per app. Every contract change would then need several coordinated pull requests.

## 4. What are the trade-offs?

- More moving parts than the features justify today: that is the price of proving 12 different capstones.
- Exact version pins mean upgrades are deliberate work, and security fixes do not arrive by themselves.
- Hooks help an agent but cannot be trusted alone. A hook can be disabled, so CI repeats every rule.
- The repo is public, so CI is free and the code can be shown, but a leaked secret would be public at once (ADR 0007).

## 5. How would I troubleshoot it?

Follow the path from the outside in: page, API, database. `pnpm run doctor` checks the machine, `pnpm ports` prints the
addresses, and `/readyz` names the dependency that is failing.

**Cause a failure on purpose.** With `pnpm dev` running, stop only the database:

```bash
docker stop drop-tracker-postgres-1
```

Open the API's `/healthz` and `/readyz` (the port is `API_PORT` in `pnpm ports`), then reload the web page. Before looking,
write down which of the three should still work. Start the database again with
`docker start drop-tracker-postgres-1`, and watch whether the API recovers without a restart. Find the line that explains
why.

## 6. What should I understand independently of this project?

- What happens between typing an address and seeing a page rendered on a server.
- How a connection pool works, and what happens when it runs out.
- Liveness and readiness, and why they are separate.
- What a lockfile guarantees and what it does not.
- How a git hook, a CI check and a server-side permission differ in what they can stop.

## 7. What interview questions could come from it?

- Why would you separate a web app's server from its API?
- A service is running but every request fails. Which health check should notice, and what should happen next?
- How do you stop one part of a monorepo from depending on something it should not?
- How do you decide whether a new dependency is safe to add?
- What makes a test suite flaky, and what do you do about it?

## In my own words

<!-- Joshua writes this. An agent leaves it empty and does not suggest text. -->
