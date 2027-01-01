# Drop Tracker

Drop Tracker reads the release emails of clothing retailers and alerts its owner to drops, restocks and sales. It starts with
Fabletics and Aniqi. Watching product pages is built too, and stays off until a retailer allows it.

It is a personal project and an engineering portfolio: each part is built to prove one of 12 capstones, from strict
TypeScript to Kubernetes on AWS.

**Status:** the foundation. A web page, an API, a worker and a database run and talk to each other. There are no product
features yet, no retailer is contacted, and nothing is deployed. `work/STATUS.md` has the detail.

## Run it

You need Git, Docker, and pnpm (`corepack enable pnpm`). pnpm fetches the right Node version itself.

```bash
pnpm install
pnpm run doctor        # says what is missing
pnpm services:up       # Postgres and Valkey, reachable only from this machine
pnpm db:seed           # optional: invented products and people, after pnpm db:migrate
pnpm dev               # applies migrations, then starts web, SPA, API and worker; prints their addresses
```

`pnpm check` runs the fast checks. `pnpm check:all` runs everything CI does; it needs
`pnpm exec playwright install chromium` once.

## Find your way

| To learn                                              | Read                       |
| ----------------------------------------------------- | -------------------------- |
| How the work is done, by people and by AI agents      | `AGENTS.md`                |
| What is planned, and what changed from the first plan | `docs/plan/`               |
| Why it is built this way                              | `method/adr/`              |
| What is proved so far                                 | `docs/capstones/matrix.md` |
| Which fakes stand in for real things                  | `STUBS.md`                 |

## License

None yet. You are welcome to read the code; no permission to reuse it is given.
