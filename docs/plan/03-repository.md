> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 03 | Repository and development setup

### Workspace tree
```text
drop-tracker/
  apps/
    spa/                   # Vite + React Router capstone snapshot
      src/routes/
      .storybook/
    web/                   # Next.js App Router, BFF, OIDC sessions
      app/(dashboard)/
      app/api/v1/          # thin same-origin BFF
      app/auth/            # login, callback, logout
      lib/server/
      Dockerfile
    api/                   # Express REST API; independent container
      src/routes/
      src/middleware/      # jwt, roles, validation, error
      src/controllers/
      src/services/
      src/repositories/
      Dockerfile
    worker/                # BullMQ scanner/dispatch/send
      src/queues/
      src/services/
      src/providers/
      Dockerfile
  packages/
    domain/                # strict TS/schema/diff utility library
    db/
      prisma/schema.prisma
      prisma/migrations/
      src/                 # generated client wiring, transactional repos
    adapters/              # Fabletics first; fixtures
    ui/                    # typed shared UI and stories
    state/                 # Zustand UI state, not server cache
  infra/
    bootstrap/             # S3 state, OIDC, bootstrap role
    modules/               # network, data, eks, identity, cicd, obs
    environments/dev/      # foundation.tf, dev.tfvars, backend.hcl
    environments/staging/  # separate backend state and resources
    workloads/dev/         # Helm Terraform releases, private execution
    workloads/staging/
  deploy/
    helm/drop-tracker/     # web, api, worker, services, migration job
    kind/                  # local cluster config + dev-only values
  .github/workflows/       # CI, terraform plan, apply, release
  tests/e2e/
  docs/adr/, docs/capstones/, docs/quality/
  docs/runbook.md, docs/slide-deck/
  compose.yaml             # Postgres, Redis/Valkey, local identity fixtures
  pnpm-workspace.yaml, package.json, pnpm-lock.yaml
  .env.example, tsconfig.base.json, README.md
```

### Foundation checklist
- [ ] Private GitHub repo and main branch protection. Write explicit approved scope, feature flags, environment policy, README, license and secret scanning. Choose a currently supported Node LTS compatible with Next, Vite, Storybook, Prisma and Playwright; pin Node/pnpm in .node-version, packageManager, lockfile and image base tags/digests.
- [ ] pnpm workspaces apps/* and packages/*; packages named @drop-tracker/spa, web, api, worker, domain, db, adapters, ui, state. Declare workspace:* dependencies, internal exports and build order. Strict TypeScript; no explicit any in domain lib, no unchecked source data casts.
- [ ] Scaffold Vite React TS app and then migrate shared UI to Next; configure shared Tailwind tokens and no second competing React. ESM Node APIs/worker, tsx for local DX, tsc for compiled production JS. API and worker use shared Prisma package/server-only imports.
- [ ] Docker Compose: local PostgreSQL with isolated migrations role, local Redis or Valkey with durable volume and noeviction for queue, fake sender and test-only JWT issuer/fixtures. Bind services to localhost. No dev defaults on AWS. Never connect CI to live retailer source.
- [ ] Install and pin Docker Engine/Compose, AWS CLI v2, Terraform CLI, kubectl compatible with selected EKS version, Helm, kind, TFLint, Checkov, git; use isolated Python environment or pinned container for Checkov. No AWS account actions until approved and configured.

### Bootstrap commands (initial scaffolding only)
```bash
pnpm create vite@latest apps/spa --template react-ts
pnpm create next-app@latest apps/web --ts --tailwind --eslint --app
# Create API, worker and shared package.json / tsconfig files.
pnpm add -Dw typescript @types/node prettier eslint typescript-eslint vitest
docker compose up -d postgres redis
# After dependencies, schema, config and secrets are initialized:
pnpm --filter @drop-tracker/db exec prisma generate
pnpm --filter @drop-tracker/db exec prisma migrate dev --name initial
pnpm install --frozen-lockfile
pnpm -r build
pnpm dev:spa
pnpm dev:api     # separate terminal
pnpm dev:worker  # separate terminal
pnpm dev:web     # separate terminal
```
Scaffold with reviewed current compatible versions, then pin resolved versions/commit lockfiles. Sample commands require named package manifests and scripts first. No run of prisma migrate dev on shared/cloud databases. Use least-privilege local DB accounts. Prisma version-specific config belongs in db package.

### Workspace script contract
- dev:spa/web/api/worker; build (topological packages first), lint, format:check, typecheck, test, test:integration, test:e2e, test:a11y, audit:perf, build-storybook.
- db:generate, db:migrate:dev, db:migrate:deploy (trusted migration image/job only), db:seed:fixture (local/test only), db:check.
- scan:fixture and scan:manual (operator approved, dry-run by default), worker:health, capstone:verify.
- infra:fmt, infra:validate, infra:lint, infra:policy, infra:plan; apply only controlled CI after reviewed merge, not uncontrolled local/console changes. Pin Terraform providers in .terraform.lock.hcl; document destroy and state recovery.
