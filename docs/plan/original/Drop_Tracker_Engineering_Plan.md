# DROP TRACKER
## Engineering implementation plan | AWS edition

**Prepared for Joshua Vaneps | December 31, 2026 | v2.0**

A discipline-by-discipline implementation blueprint for a private multi-retailer product-release and restock service and an engineering portfolio targeting twelve core capstones. Initial retailer: one permitted Fabletics US men's new-arrivals source. Additional candidates: Nike, New Balance, UGG. This document is a plan, not a deployed system or earned certification.

### Final stack decision
- **Frontend:** TypeScript, Vite React SPA (React Router, Zustand, TanStack Query), shared UI + Storybook, then Next.js App Router, Tailwind CSS and a server-side BFF (backend for frontend).
- **Backend:** standalone Node.js + Express REST API, Zod validation, Prisma ORM and PostgreSQL. Cognito user pools (OAuth authorization-code + PKCE, JWT access tokens, groups and RBAC). No Supabase runtime.
- **Database:** private AWS RDS PostgreSQL; Prisma schema + versioned SQL migrations as single schema authority; least-privilege database roles and row-level protections.
- **Background worker:** Node.js, BullMQ, Redis/Valkey via ElastiCache, HTTP/Cheerio first; isolated Playwright only if the source permits and requires rendering. Resend email.
- **AWS and Kubernetes:** EKS with managed node groups, ECR, VPC, ALB, ACM, Route 53 or existing DNS, Secrets Manager, Cognito, CloudWatch, IAM, private RDS/cache. Docker, local kind, Helm and kubectl.
- **IaC / CI/CD:** Terraform reusable modules, separate dev and staging state, S3 native state lock, GitHub Actions OIDC, plan on PR/apply on merge, private VPC CodeBuild executor for EKS and migration paths, Checkov zero high findings, TFLint. Quality: Vitest, Supertest, Playwright, Testing Library, axe, Lighthouse CI, web-vitals.

### Scope and effort
**12 core capstones:** 5 frontend + 1 Node.js + 4 AWS + 2 Core DevOps. Optional vanilla JavaScript, Vue and Angular are explicitly out of scope; Python, .NET, Java and Azure are not parallel tracks. Node/AWS are selected project tracks; if the learning program requires formal assignment/approval, confirm before claiming credit. Module assignments and certifications are not counted as Rung 3 capstones.

**Estimated implementation:** 155-296 focused engineering hours (11-20 weeks at 15 hours/week). Excludes formal coursework/certs, retailer approval delays and extra learning time. Prototype locally; provision real AWS dev/staging only after estimating and authorizing cost. An EKS deployment is not a $30-$80/month lean PaaS solution. AWS costs and optional production are explicitly budget-gated.

### Contents
- 01 Product scope and acceptance criteria
- 02 Architecture and responsibilities
- 03 Repository and development setup
- 04 Dependency and service inventory
- 05 Database, Prisma and identity
- 06 Backend / Express and Next server seam
- 07 Monitoring / retailer integrations
- 08 Server-side worker and scheduling
- 09 Alerting and notification delivery
- 10 Frontend / UI engineering
- 11 Security, compliance and reliability
- 12 QA and testing strategy
- 13 Cloud architecture and AWS infrastructure
- 14 Kubernetes and container engineering
- 15 Terraform, governance and CI/CD
- 16 Implementation backlog, budget and effort
- 17 Operations and expansion
- 18 Capstone acceptance matrix and evidence
- 19 Engineering reference links
- 20 Slide Deck (final project milestone)

## 01 | Product scope and acceptance criteria

### Goal and user journey
Joshua signs in privately, selects approved retailer sources, categories, product/colorway/restock event types, supported sizes, and verified email alerts. The monitoring worker runs on its own schedule even if the site is closed. Every validated change enters a feed; matching rules cause alert delivery. The dashboard displays latest successful scan, freshness, errors, and delivery history.

### MVP and portfolio boundary
| Feature | Initial private release | Later |
| --- | --- | --- |
| Retailers | One approved Fabletics source | Nike, New Balance, UGG, more adapters |
| Events | New product; new colorway if stable ID; restock only if actual inventory exposed | Price change, upcoming official announcements |
| Alerts | Verified email, dashboard feed | Discord, web push, digest, SMS with opt-in |
| Users | Private invite-only account; operator vs user roles; test second account | Shared invitations, quotas and broader support |
| Monitoring | 30-minute nominal interval or slower permitted minimum | 5-15 minutes only if approved and justified |
| Deployment | Local development -> AWS dev -> AWS staging capstone release | Optional persistent production after explicit cost approval |

### Product semantics
- A new product is a previously unseen stable retailer/market product ID; new colorway is a distinct stable color ID for an existing product. No notices for listing reorder, name/price edit or temporary outage.
- Restock requires a fresh, previously confirmed OOS observation then confirmed in-stock for the identical variant. Unknown or absent != OOS. Reject stale or incomplete evidence.
- Initial valid complete scan establishes silent baseline. Do not email all historical items on watch creation; allow an explicit test message. First seen is observation time, not retailer publish time.
- Initial region US, currency USD; differentiate member vs public prices and locales. Optionally supported stock/size capability must be explicit. Do not guess inventory or assume Fabletics provides permitted access.
- Only approved public/authorized source use, no access control or automation restriction bypass. All production scans and sends default disabled until expressly approved.

### Release gate
- [ ] Source permission, sample fixtures, identity and inventory capability verified; approved cadence registered.
- [ ] Silent baseline -> fixture new product -> exactly one durable event/delivery per recipient/channel, repeat identical scans -> no duplicate.
- [ ] Failed/partial or unknown inventory does not yield a restock. Retry/restart safely; old worker lease cannot commit a stale result.
- [ ] Private sign-in, role enforcement and two-user isolation work. Dashboard, monitors, event feed, settings and test alert work end to end.
- [ ] CI tests, quality audit, AWS staged deployment, Terraform evidence, Kubernetes evidence, cost review and tested backup/rollback complete; actual desk review required for capstone credit.

## 02 | Architecture and responsibilities

### Production-like AWS topology
```text
             Browser (HTTPS)
                   |
    Cognito managed login (OIDC + PKCE)
                   |
           ALB + ACM TLS (public subnets)
                   |
  +------------------- AWS VPC ------------------------+
  | EKS private subnets (two AZs, managed node groups) |
  |   Next.js web/BFF --> Express API (ClusterIP)      |
  |      |                |       |                    |
  |      | session store  |       +--> API-only role   |
  |      |                |                            |
  |      +--> ElastiCache |       +--> RDS PostgreSQL  |
  |           Valkey      |       |    (private)       |
  |              ^        |       |        ^           |
  |              |        |       |        |           |
  |       Node worker --> Prisma/db  durable events    |
  |       BullMQ queues, scanner, outbox, sender       |
  |              |                                     |
  |        controlled NAT egress                       |
  +--------------|------------------------------------+
                 +--> approved retailer / Resend
     ECR images | Secrets Manager | CloudWatch
     GitHub Actions OIDC -> Terraform / private CodeBuild
```

Next renders server pages and backs frontend forms with a real server seam. Next calls Express over private service DNS; browser never receives DB credentials, Redis credentials or provider tokens. Express owns REST contracts, JWT verification, RBAC and user-scoped database operations. Worker owns approved network scans, durable diff transactions and delivery; neither web nor API runs long scans inline. PostgreSQL is authoritative for catalog, rules, events, due work and outbox. Redis is a recoverable coordination layer (not authoritative alert history).

### Responsibility matrix
| Workstream | Owns | Does not own |
| --- | --- | --- |
| React SPA / shared UI | 4+ routes, components, state, user experience, Storybook | Production identity/DB |
| Next web/BFF | SSR/server data, OIDC session, server form route handler, safe API client | Direct DB access or business-rule duplication |
| Express API | Authentication, JWT + RBAC, validation, typed CRUD, ownership, REST docs | Polling retailer sites |
| Prisma / RDS | Schema, migrations, constraints, transaction repositories and RLS | Retailer-specific parsing |
| Node worker | Scheduler, adapters, leases, retries, catalog diff, durable delivery | UI rendering |
| Cloud / DevOps | Network, RDS/cache, EKS, IAM, Helm, IaC, CI, costs, recoverability | Application feature rules |
| QA / security | Fixture test suite, policy checks, audit, recovery and capstone evidence | Unapproved live scraping |

### Why these architectural choices
| Selected | Alternatives and tradeoff |
| --- | --- |
| React SPA -> Next App Router | Keep React Router proof separate; migrate reusable UI to real server seam instead of nesting Router inside Next. Vue/Angular duplicate scope. |
| Express + Prisma | Satisfies explicit Node rubric; separate API adds a service but protects business rules. Next-only handlers simpler but not enough for backend capstone. NestJS/GraphQL unnecessary here. |
| RDS + Cognito | AWS-managed private Postgres + identity meet AWS/Terraform requirements; replaces Supabase Auth/DB, more IaC effort. Mongo/document data less natural for relational event/outbox constraints. |
| EKS + Helm | Meets Kubernetes capstone and same deployable containers; ECS/Fargate or PaaS simpler/cheaper but would leave Kubernetes evidence separate. Local kind first. |
| Terraform modules + S3 lockfile | Reproducible AWS infrastructure, dev/staging isolation and policy validation; CloudFormation/CDK alternatives not selected because rubric specifies Terraform. |
| BullMQ + Valkey | Scheduler and retries with durable DB reconciliation; simple cron plus SQL possible but requires manual queue orchestration. Verify engine commands/locking. |
| HTTP/Cheerio first | Efficient static parsing, approved browser fallback only where necessary; Playwright has CPU/memory, sandbox and reliability cost. |
| Resend | Transactional email with provider idempotency; SES is a viable AWS alternative but sender onboarding and dedupe differ; document chosen channel and provider limits. |

Maintain actual architecture decision records (ADRs) in docs/adr as technical decisions are made, including alternatives, evaluation, constraints, rejected options, downsides, and follow-up. The final deck must use actual implementation evidence, not assume plan decisions were implemented unchanged.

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

## 04 | Dependency and service inventory

Direct intended dependencies, not a lockfile or version promise. Install in listed package (or common root dev tooling); exact compatible versions pinned when implementing. Transitive dependencies are recorded by lockfile. Avoid copying provider secrets to package/browser bundles.

### Frontend and shared packages
| Package | Placement / purpose |
| --- | --- |
| next, react, react-dom | Next app; match React versions in SPA, UI and state |
| vite, @vitejs/plugin-react, react-router (v7) or react-router-dom (v6) | Vite SPA; one Router major confirmed with assessor |
| zustand, @tanstack/react-query | Shared client state vs server cache; both apps |
| react-hook-form, @hookform/resolvers, zod | Rule forms and shared typed validation |
| tailwindcss, @tailwindcss/postcss, postcss, @tailwindcss/vite | Next and SPA appropriate build integrations; shared tokens |
| lucide-react, clsx, tailwind-merge | Shared UI icons/classes |
| server-only, openid-client, ioredis | Next BFF server-only code exchange, session store and private API client; built-in fetch; no direct DB |
| storybook, @storybook/react-vite, @storybook/addon-docs, @storybook/addon-a11y | SPA stories/documentation; align compatible Storybook release |
| web-vitals | Interactive page measurements; avoid PII and distinguish lab/field data |

### Backend, database, worker
| Package | Placement / purpose |
| --- | --- |
| express, zod, helmet, express-rate-limit, pino, pino-http | API runtime, validation, headers, rate limits, structured logging |
| aws-jwt-verify | Express Cognito access JWT verification, issuer/client/token use/scope/expiry |
| @aws-sdk/client-cognito-identity-provider | API fetch verified identity attributes with scoped access token if needed |
| @asteasolutions/zod-to-openapi, swagger-ui-express | Typed OpenAPI docs; private or admin-only docs route, generated spec in CI |
| cors | Only if needed for approved development SPA origin; no broad production CORS |
| prisma (CLI/dev + migration image), @prisma/client, @prisma/adapter-pg, pg | db schema, generated client, Node Postgres driver & pooling, explicit transaction SQL for leases/outbox/RLS |
| bullmq, ioredis, pino, zod, resend, dotenv | Worker queues, Redis connection, logs, validation, email; dotenv local only or Node env-file |
| cheerio, playwright | Adapter static HTML parsing; Playwright optional approved render fallback; install Chromium only for worker/browser variant |
| Node built-ins | crypto (random session IDs, hashes/AES-GCM session encryption with rotated keys), fetch, AbortController, URL, timers; avoid extra HTTP dependency |

### Tooling, tests and CI
| Package / tool | Purpose |
| --- | --- |
| typescript, @types/node, @types/react, @types/react-dom, @types/express, @types/pg, @types/swagger-ui-express | Type checking, dev dependencies |
| tsx, eslint, eslint-config-next, typescript-eslint, eslint-plugin-jsx-a11y, prettier | Local runtime and enforce strict/no-any domain, formatting/a11y |
| vitest, @vitest/coverage-v8, supertest, @types/supertest | Unit, real Express HTTP, DB/auth/queue integration |
| @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, jsdom | UI test cases |
| @playwright/test, @axe-core/playwright, axe-core, @lhci/cli | End-to-end, WCAG checks and Lighthouse regression checks |
| Git, pnpm, Node LTS, Docker/Compose | Dev runtime and build containers |
| AWS CLI v2, Terraform, kubectl, Helm, kind | Infrastructure and cluster tooling; pin compatible releases |
| TFLint + AWS ruleset, Checkov, terraform fmt/validate | IaC linting and policy scanning; CI fail on high findings and review all failures |
| trivy (CLI/container), GitHub Actions | Image and dependency security scanning; pin Actions commit SHAs |

### Example installation by workspace
```bash
# Create all packages/manifests first; framework scaffolds provide core deps.
pnpm --filter @drop-tracker/spa add react-router @tanstack/react-query web-vitals
pnpm --filter @drop-tracker/state add zustand
pnpm --filter @drop-tracker/ui add lucide-react clsx tailwind-merge
pnpm --filter @drop-tracker/spa add -D @tailwindcss/vite
pnpm --filter @drop-tracker/domain add zod
pnpm --filter @drop-tracker/web add server-only openid-client ioredis web-vitals
pnpm --filter @drop-tracker/api add express zod helmet express-rate-limit pino pino-http
pnpm --filter @drop-tracker/api add aws-jwt-verify @aws-sdk/client-cognito-identity-provider
pnpm --filter @drop-tracker/api add @asteasolutions/zod-to-openapi swagger-ui-express
pnpm --filter @drop-tracker/api add -D @types/express @types/swagger-ui-express supertest @types/supertest
pnpm --filter @drop-tracker/db add @prisma/client @prisma/adapter-pg pg
pnpm --filter @drop-tracker/db add -D prisma @types/pg
pnpm --filter @drop-tracker/worker add bullmq ioredis pino zod resend dotenv
pnpm --filter @drop-tracker/adapters add cheerio
pnpm --filter @drop-tracker/adapters add playwright # only if approved and required
pnpm add -Dw tsx @types/node eslint typescript-eslint eslint-plugin-jsx-a11y prettier 
pnpm add -Dw vitest @vitest/coverage-v8 @playwright/test @axe-core/playwright axe-core @lhci/cli
# Add Testing Library deps to relevant UI test workspaces.
pnpm --filter @drop-tracker/spa add -D @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
# Storybook init in apps/spa, then align core/framework/addon versions.
cd apps/spa
pnpm create storybook@latest
pnpm add -D @storybook/addon-docs @storybook/addon-a11y
cd ../..
pnpm exec playwright install chromium
```
Install react-hook-form/@hookform/resolvers/zod in forms workspaces, @tanstack/react-query in both SPA and web, matching React peers in UI/state, style dependencies in consuming workspaces; declare shared UI/state/domain and db/adapter dependencies as workspace:*; declare common workspace packages and compatible peer deps. Install optional cors only for a defined dev need; document version-specific Router package. Use exact generated Prisma config per chosen version. Install matching Chromium binaries and Linux libraries for Playwright tests/optional worker. Keep Prisma CLI in migration image; do not ship dev tooling in runtime images.

### Hosted services and prerequisites
| Account / service | Initial setup and boundary |
| --- | --- |
| GitHub | Private repo, branch protections, CI environments, OIDC trust; protected approvals |
| AWS | Authorized sandbox account/region, MFA, least-privilege bootstrap role, budget, billing alarms; staging/dev roles and separate roots |
| AWS ECR/EKS/EC2 | Repository images with immutable tags/digests; private endpoint, supported K8s, managed nodes, pod identities |
| AWS network/ALB/ACM/DNS | VPC subnets/SGs, NAT for authorized egress, TLS cert/domain, private service discovery |
| RDS / ElastiCache | Private per-environment Postgres and Valkey/Redis (TLS, auth, noeviction, backups and recovery validation) |
| Cognito / Secrets Manager | Invite-only user pool, groups/scopes, secure client callbacks; per-service secrets |
| S3 / IAM / CodeBuild | State and private plan artifact stores, OIDC trust, VPC runner and scoped access |
| CloudWatch / CloudTrail / Budgets | Logs, alarms, audit and spend controls |
| Resend / DNS | Sender domain verification, secret API key, test recipients; external service |

No accounts or infrastructure have been created. AWS services consume real money. Review billing and establish teardown before provisioning. Employer cloud/identity permissions and Node/AWS learning-track approval are separate from this design.

## 05 | Database, Prisma and identity

### Data model (Prisma maps explicit SQL constraints)
Use UUID PKs, source IDs as text, UTC timestamptz, integer minor currency units. Cognito subject is an immutable per-pool identity, not a Supabase auth.users FK. Store pool identifier/environment too if an issuer can vary. Prisma schema + committed migrations are the only schema authority, including explicit SQL RLS grants, partial indexes and constraints that Prisma cannot represent directly.

| Table | Key fields / constraints |
| --- | --- |
| profiles | id PK, cognito_sub UNIQUE, verified_email (only after verified), timezone, created_at |
| retailers | id, slug UNIQUE, name, domain, enabled; operator allowlist |
| sources | id, retailer_id, approved_url, region, category, mode, min_interval_seconds, policy_checked_at, active, parser_version |
| monitors | id, source_id UNIQUE, enabled, interval, next_due_at, lease_token, lease_until, initialized_at, last_success_at, health |
| watch_rules | id, user_id, monitor_id, enabled, event_types, category/size/color filters, channel_id, timestamps; channel belongs to user |
| products | id, retailer_id, region, external_product_id, canonical_url, name, category, first/last_seen; UNIQUE(retailer_id,region,external_product_id) |
| colorways | id, product_id, external_color_id, label, image_url, first/last_seen; UNIQUE(product_id,external_color_id) |
| variants | id, colorway_id, external_variant_id, size, availability, price_minor, currency, availability_revision, last_observed_at, last_confirmed_at; UNIQUE(colorway_id,external_variant_id) |
| scan_runs | id, monitor_id, slot_key, started_at, finished_at, status, count/errors, parser_version, source_hash; UNIQUE(monitor_id,slot_key) |
| monitor_seen | monitor_id, subject_type, subject_id, first/last_seen; UNIQUE(monitor_id,subject_type,subject_id) |
| events | id, monitor_id, retailer_id, type, product/colorway/variant IDs, occurred_at, dedupe_key UNIQUE, payload jsonb |
| notification_channels | id, user_id, type, verified recipient, enabled, timestamps; owner-scoped |
| notification_deliveries | id, user_id, event_id, channel_id, state, attempts, next_attempt_at, provider_id, last_error, lease; UNIQUE(event_id,user_id,channel_id) |
| notification_attempts | id, delivery_id, attempt_no, outcome/sanitized_error, timestamps; UNIQUE(delivery_id,attempt_no) |
| test_delivery_requests | id, user_id, channel_id, state, expiry, rate-limit audit, lease, provider_id |
| manual_scan_requests | id, operator_id, monitor_id, status, requested_at, audit result |
| worker_heartbeats | instance_id PK, role, last_seen_at, version, status |

One global monitor per approved source aggregates many user watch rules; no extra retailer traffic per user. For size alerts, require real variant ID and state; use deterministic source-specific identity and only synthetic default colorway if truly no distinction. Composite FKs/transaction checks enforce channel ownership.

### Prisma migration and query checklist
- [ ] Schema enums, FK relations, unique constraints and timestamp rules; index enabled next_due_at, watcher monitor/user, event cursor (occurred_at,id), deliveries status/next_attempt_at, scan-run history and FK paths. Use migrations with reviewed SQL for RLS and database-specific partial indexes.
- [ ] Local prisma migrate dev, prisma generate, fixture seed. CI build/test against clean Postgres applies committed migrations with dedicated migration role, including SQL RLS and constraints; checks schema drift separately. AWS migration pipeline uses prisma migrate deploy once per environment via authorized private migration job, never migrate dev or db push. Use backwards compatible expand/contract migrations, backups, dedicated migration credentials and rollback plan.
- [ ] Shared generated client via @prisma/client + version-appropriate @prisma/adapter-pg; separate API and worker instances per process and restricted DB roles. Set conservative pools, connect TLS with AWS RDS CA verification, close on shutdown. Manage credentials via Secrets Manager. Prisma is ORM authority; use parameterized $queryRaw / $executeRaw only for row locks, due work, transactional RLS context and special SQL; never unsafe interpolated SQL.
- [ ] Persist observations, event insertion and outbox in one DB transaction; use locks/fencing and unique constraints; do not hold transaction open during retailer request. Test duplicate scans, out-of-order events, races and foreign-key ownership.
- [ ] RLS on user-owned tables, no default access. For API transactions, set transaction-local verified actor ID (e.g., set_config app.user_id true) and role from validated JWT-derived application context; all repository queries in same transaction. Roles not owners / BYPASSRLS; test grants and cross-user isolation. Restrict worker privileges to required tables and use deliberate worker policy; migration/admin DDL identities never in API/web/worker. No browser/public network DB access.

### Identity and session model
Cognito user pool: invite/admin-created users, block self-signup, enforce MFA for operator where supported, dedicated dev/staging pools and clients, callback/logout allowlist and minimal scopes. Use managed sign-in OAuth authorization code with PKCE, state, nonce. Next server exchanges code with openid-client; use pinned compatible protocol client, validate issuer/client ID/nonce, one-time flow and exact callback; no implicit grant or tokens in URLs.

Next creates cryptographically random opaque session ID stored in Secure HttpOnly SameSite=Lax cookie (short idle/absolute TTL). Store token set encrypted at rest in private Redis session namespace using distinct ACL user/key prefix from BullMQ; rotate key, encrypt token data with authenticated encryption, lock refresh, revoke/delete session on logout; handle Redis loss by sign-in again. No token in browser localStorage/client session DTO, no DB access from Next. Use TLS and CSRF Origin/token validation for mutations; rotate session on auth, verify callback and prevent open redirect. If session isolation/security cannot be validated, use separate cache; never mix unrestricted credentials.

Express verifies Cognito access JWT via aws-jwt-verify: signature/JWKS, correct pool/issuer, client_id or expected audience as appropriate, token_use access, expiry, relevant scopes, user subject, groups allowed by route. Reject ID tokens as API bearer tokens. Role groups USER and OPERATOR (operator controls approved sources). Verify email attributes through authorized Cognito GetUser with appropriate scope, matching subject; never trust email supplied by browser. Synchronize profile only after verified identity; test missing/unverified attributes. Group changes take effect on token refresh, mitigate stale elevated access with short token lifetime and server-side operator revocation check for destructive operations.

| Actor | Allowed operations |
| --- | --- |
| Anonymous | Login/callback and minimal health |
| USER | Own preferences/channels/deliveries; events for authorized subscribed sources; never edit system catalog |
| OPERATOR | Approved source configuration/pause/manual eligible scan, operational status; auditable, no arbitrary destinations |
| Worker DB user | Catalog/runs/events/outbox, rule read for matching; no identity admin |
| Migration role | Versioned DDL, no ordinary web runtime use |

Local test auth uses test fixtures/public keys with real signature/expiry tests and explicit env guards. AWS dev/staging integration must validate actual Cognito flow and groups; fixture issuer never enabled cloud. CI verifies 401/403 and two-user isolation across API, SQL grants/RLS. Retain scan metadata 30 days, event/delivery history 180 days initially; document deletion, raw fixture handling and backup limits.

## 06 | Backend / Express and Next server seam

### Independent Express service (NodeJS capstone)
Request flow: router -> JWT middleware -> RBAC/ownership + validated params/body -> controller -> domain service -> Prisma repository -> typed serializer. Scope requests by the verified actor, not supplied user_id. Use dependency injection for repositories/notifications, no global arbitrary credentials, error boundary, structured request IDs, Helmet, bounded body and request timeouts, rate-limit by actor and route; shared limiter in Redis if horizontally scaled using reviewed compatible store or implement deliberate atomic Redis counter/TTL. Do not expose raw errors or trust arbitrary proxy headers. API ClusterIP is internal, not public ALB ingress; no wide CORS; optional local SPA fixture mode.

### HTTP contracts (REST /api/v1)
| Method + path | Contract |
| --- | --- |
| GET /retailers | Approved active sources and capabilities |
| GET /monitors | User-relevant source, health/freshness, effective interval |
| GET/POST /rules | Own rule list/create; 201 for create |
| PATCH/DELETE /rules/:id | Update or remove owned rule; validate same-user verified channel; 404 scoped miss |
| GET /events | Cursor paginated feed, retailer/type/date only where authorized |
| GET /events/:id | Product/event metadata and observed stock when supported |
| GET /channels | Own verified notification destinations |
| POST /channels/:id/test | Rate-limited durable test intent; 202, independent mock/live pipeline |
| GET /deliveries | Own history, status, cursor paging |
| POST /admin/monitors/:id/scan | Operator only; durable next-eligible request, 202; never scrape within API |
| POST /admin/monitors/:id/pause | Operator only; pause, audit, reject queued work |
| GET /healthz and /readyz | Lightweight health + readiness; probes not public detailed diagnostics |
| GET /openapi.json (private) | Versioned OpenAPI from shared Zod models; reviewed scopes/statuses/errors |

### Shared contract
```ts
export type EventType = 'NEW_PRODUCT' | 'NEW_COLORWAY' | 'RESTOCK';
export type Availability = 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN';
export interface WatchRuleInput {
  monitorId: string;
  enabled: boolean;
  eventTypes: EventType[];
  categories: string[];
  sizes: string[];
  colors: string[];
  channelId: string;
}
export interface EventDto {
  id: string; eventType: EventType;
  retailer: string; productName: string;
  productUrl: string; imageUrl?: string;
  detectedAt: string; color?: string; size?: string;
  availability?: Availability;
  priceMinor?: number; currency?: string;
}
```
Rule validation: empty filters mean all supported values, unsupported capabilities disabled. Never treat unknown as a size match for restocks. Apply size restrictions to new products only when matching availability is known; document status in UI. Reject arbitrary retailer URLs, UUID/enum/array overflows and foreign ownership.

### Next.js BFF (meta-framework capstone)
- [ ] Server-rendered dashboard and monitor detail pages use a server-only private Express client. Forward verified access token from server-side session; Express remains authorization authority. Explicit cache/no-store for personalized live data; use suitable caching only for non-sensitive static assets/public config and document tradeoff.
- [ ] Route handler backs real watch form POST/PATCH (origin/CSRF, session, Zod validation, call Express, map response); server action optional. Other same-origin thin handlers forward allowed contracts to fixed internal URL, never user-supplied proxy targets. Refresh tokens only server side; no leak to browser or logs.
- [ ] Frontend uses TanStack Query for interactive server-state updates; Next SSR for initial pages. Reuse types and components from tagged React SPA. Test UI route mutation across actual Next -> Express -> Prisma -> Postgres in staging/fixture.
- [ ] Document request/response examples, 400, 401, 403, 404, 409, 429, 500 and safe correlation IDs; private no-store for user responses. Cursor (occurred_at,id), max page size 50. Supertest covers REST auth roles, validation, persistence and concurrency with test DB; verify real Cognito/AWS deployment separately.
- [ ] Publish OpenAPI schema and CI/deployment evidence for NodeJS capstone. Do not count a Next-only API as Express credit.

## 07 | Monitoring / retailer integrations

### Stage 0: retailer discovery (do this before building each adapter)
1. Identify official release feed, permitted retailer listing, sitemap, announcement page or API that actually represents the desired products. Prefer official approved feeds/APIs over HTML. Determine region, currency, category, variant IDs and availability semantics.
2. Review terms, robots directives, rate limits and permissions for the intended automated access. Obtain permission where needed. If prohibited, require authentication not authorized for this use, or blocked by bot protection, pause and use official feeds/retailer alerts or request access. Robots alone is not permission.
3. Create a source capability matrix: stable product IDs? colors? size availability? completeness/pagination? last modified? permitted interval? Record the reviewed date and sample fixture. Do not assume endpoint URLs or current retailer policies from this plan.
4. Inspect a permitted sample manually; store only sanitized minimal fixtures that you are allowed to keep. Avoid raw credentials and unnecessary copied assets. Choose static JSON-LD/approved feed/HTML first; use Playwright only for approved JavaScript rendering if necessary.

### Candidate source backlog (not validated)
| Retailer | First integration question | Planned scope |
| --- | --- | --- |
| Fabletics | Is there a permitted public US men's new arrivals source with stable style/color IDs? | Start here; new products first, sizes only if reliably reported |
| Nike | Can an official release/launch feed or approved listing provide stable style/color IDs? | Separate upcoming release vs observed drop; no login automation |
| New Balance | Is there an approved US new arrivals/launch listing with stable style IDs? | New releases/colorways; restock capability TBD |
| UGG | Which permitted US new arrival source supports relevant footwear and sizes? | New product first; variants only if reliable |

### Adapter interface and normalization
```ts
interface AdapterContext {
  sourceId: string; approvedUrl: string;
  region: string; maxPages: number; timeoutMs: number;
  signal: AbortSignal;
}
interface Observation {
  externalProductId: string; canonicalUrl: string;
  name: string; category?: string;
  externalColorId?: string; color?: string; imageUrl?: string;
  variants: Array<{
    externalVariantId: string; sizeLabel?: string;
    availability: 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN';
    priceMinor?: number; currency?: string;
  }>;
}
interface ScanResult {
  observations: Observation[];
  complete: boolean; parserVersion: string;
  fetchedAt: string; warnings: string[];
}
interface RetailerAdapter {
  slug: string;
  fetchAndParse(ctx: AdapterContext): Promise<ScanResult>;
}
```
Register adapters in a trusted allowlist: `fabletics`, `nike`, `new-balance`, `ugg`. A source is not an arbitrary URL entered from the browser. Configure exact allowed origins/paths, pagination bounds and capability flags in reviewed code/config. Normalization trims whitespace, standardizes case only where proven safe, converts currency without floating-point rounding ambiguity, keeps source IDs intact and validates URL hosts. Use canonical product URL rather than tracking links; exclude personal tracking parameters.

### Fetch pipeline
- [ ] Start with native `fetch` and AbortController; accept valid content types, enforce body and page limits, timeout (initial 20s HTTP, 60s browser total), redirect policy and domain rate limit. Use conditional requests (ETag/Last-Modified) when source supports them. 304 means unchanged/healthy, not empty catalog.
- [ ] Parse source-specific structured data or allowed HTML using Cheerio. Validate observations with Zod. Use exact IDs from approved data; if stable ID unavailable, flag unsupported rather than guessing identity by product title.
- [ ] Where an approved page needs a browser, run Playwright Chromium in isolated non-root process/container with sandbox and restrictive egress; use fresh contexts and deterministic waits for expected listing. Limit concurrent browser jobs to one initially, cap resources, and close context/browser on failure. Do not bypass captchas, rate limits, access controls or authentication barriers.
- [ ] Follow pagination only to approved hosts/paths and stop at configured bound (initial 3 pages if source permits). A truncated listing is not complete. Record completeness and warnings; don't infer product removal or stock transition from absent items.
- [ ] Gate on expected page signature, minimum valid count or explicitly verified empty listing, schema, and suspicious count drop versus baseline. Reject challenge page, missing content, malformed variants or unexpected locale. Quarantine partial/invalid scans and notify operator; no false events.
- [ ] Adapter test suite: known listing, pagination, reordered cards, title edit, new product, new color, OOS -> in stock, unknown stock, malformed HTML, challenge response and HTTP errors. Each adapter has its own fixtures and README.

### Event/diff rules and idempotency
| Scenario | Expected behavior |
| --- | --- |
| First valid complete scan | Persist catalog + source baseline; no drop/restock event |
| New product identity after baseline | `NEW_PRODUCT`; suppress additional color alerts for its initial colorways |
| Existing product, new stable colorway | `NEW_COLORWAY` once, only if source supports color identity |
| Same item reordered or renamed | Update metadata, no drop |
| Confirmed OOS -> in stock (same variant) | `RESTOCK`; increment variant's stock-transition revision |
| Unknown -> in stock / variant never seen | No restock; establish observation without claiming an OOS transition |
| One item absent / listing partial | No OOS or deletion inference; status is stale/unknown |
| Product seen earlier via another source | Record source membership; avoid global duplicate drop intent unless explicitly separate region/event policy |
| Source failure or changed structure | Record health/error, leave confirmed states untouched, no alert |

Use durable keys, not time-based guesses: `new-product/<retailer>/<region>/<product-id>`; `new-color/<product-domain-id>/<color-id>`; `restock/<variant-domain-id>/<revision>`. Hash stable components if IDs contain separators or are large; construct canonical encoding. Unique constraint in `events` is final dedupe guard. A variant may change more than once; revision distinguishes real repeated restocks. Track last confirmed observation and timestamp separate from most recent unknown observation; no restock based on a stale OOS state (initial freshness threshold 2 successful eligible intervals, configurable). Never compare different market inventories.

## 08 | Server-side worker and scheduling

### Processes and queues
Run one always-on Node worker service initially in its own EKS Deployment: scheduler registration, due dispatcher, scan worker, email delivery worker and health endpoint. Use the shared Prisma client with worker-only PostgreSQL role; explicit interactive transactions and parameterized SQL for row locks, due slots, fenced leases and outbox. API and worker are independent deployables. Split into deployments later if browser memory or queue backlog demands it. Redis/Valkey must support BullMQ locking and scheduling primitives; local AOF where appropriate, managed ElastiCache compatible cluster mode disabled, `noeviction`, TLS/auth and backup/replica options as budget permits. PostgreSQL is durable truth; verify queue-loss recovery rather than assume managed AOF. Use private networking and dedicated queue ACL/namespace, not a generic HTTP cache.

| Queue | Trigger | Payload |
| --- | --- | --- |
| `dispatch` | BullMQ Job Scheduler, e.g. every minute | no user data; find due monitors/outbox |
| `scan` | Dispatcher; bounded by approved source cadence | monitorId, slotKey, leaseToken |
| `deliver` | Dispatcher sees pending outbox | deliveryId only |
| `maintenance` | Daily scheduled job | retention / stale lease reconciliation |

### Worker flow (build and test in this order)
1. Boot validates worker env, tests DB/Redis, initializes adapter registry and queues; upsert stable scheduler IDs (`upsertJobScheduler` in compatible BullMQ versions) for dispatcher and daily maintenance. A scheduler job can be delayed by backlog; monitor lateness rather than claiming exact real-time scanning.
2. Dispatch selects due, enabled monitors via `FOR UPDATE SKIP LOCKED`, checks source policy and applied minimum interval, claims with a unique lease token and expiry, sets `next_due_at` consistently, and enqueues scan jobs with a deterministic queue-safe hashed ID. If enqueue fails or process dies between DB commit and enqueue, leave recovery metadata and let expiry/reconciliation requeue the same `slot_key`. Reconcile expired leases first; prevent starving due sources.
3. Scan worker validates lease ownership, enabled flags, due slot and source policy. Acquire a global per-origin limiter/lock across jobs (one concurrent request group per origin initially); recheck rate limits before each page/attempt. Use a shared cooldown record on 429/Retry-After. If no slot, reschedule safely. Use abort timeout and lease renewal.
4. Run adapter, persist run outcome, normalized catalog, membership and events inside a DB transaction. Apply rows in deterministic order; reject older observation timestamps; verify active lease token within transaction to prevent stale worker commits. For successful complete scan, initialize baseline or diff with locked previous state. Do not hold transaction open while fetching.
5. On event insert, evaluate currently enabled watch rules once using normalized attributes and supported capabilities, construct one outbox delivery per recipient/channel (unique keys) in the same transaction. A rule edited after event does not resend history. Before send, recheck channel enabled/verified and user eligibility; suppress if unsubscribed or no longer matches.
6. Release lease after result is durably persisted; update health and next due time from completion/cadence policy. Retries use the same logical slot, not a new baseline. On final failure record error and next eligible due time; do not erase last good scan timestamp.
7. Dispatcher claims due notification deliveries and enqueues one job per delivery. Delivery worker atomically claims outbox row, persists attempt state, sends, records provider ID/status or schedules retry. Database reconciliation repairs queue-lost pending or expired leases. Keep delivery keys stable across retries; see alerting discipline.

### Operational settings (initial targets, subject to policy)
| Setting | Default | Reason |
| --- | --- | --- |
| Effective scan interval | 30 minutes or source-approved minimum, whichever is longer | Start modestly; lower only if authorized |
| Dispatcher tick | 60 seconds | Low overhead reconciliation |
| Max scan concurrency | 2 global HTTP, 1 per origin | Bound network and DB load |
| Browser concurrency | 1 | Bound memory/CPU |
| Scan timeout | 20s HTTP / 60s browser total | No stuck work |
| Lease | 3 minutes, heartbeat renew before expiry | Recover crashed worker; fence stale write |
| Retry | Up to 3 eligible attempts, exponential 1/5/15m + jitter but never violate approved minimum/Retry-After | Avoid repeated failures and bursts |
| Failed source | Repeated errors: exponential source cooldown, operator notice; disable on disallowed/challenge | Prevent persistent unwanted probing |

With four independent sources checked every 30 minutes, there are 192 nominal source checks per day (4 x 48), before extra pages or retries. At 15 minutes that doubles to 384. This is volume math, not permission; choose the slowest allowed cadence, cap actual requests and account for provider resource limits. Report freshness and last success, not an unqualified “live” status.

### Worker engineering checklist
- [ ] Redis connection config tailored for BullMQ worker vs producer; review current guidance on retry behavior. Configure safe job retention and bounded completed/failed job history.
- [ ] Dispatcher and scan handlers idempotent; unique DB run slot, event and delivery keys tested. Each retry obeys source minimum spacing; queued job aborts on source disable.
- [ ] Concurrency control, per-origin budget, leases, stale run recovery, outbox recovery and shutdown on SIGTERM/SIGINT. Stop acquiring new jobs, close workers/queues, browser and DB pool after in-flight time limit.
- [ ] Simple HTTP `/healthz` and `/readyz` for host; no secrets or detailed diagnostics exposed. Persist worker heartbeat; alert on stale heartbeat independent of worker.
- [ ] Structured event logs correlate `requestId`, `monitorId`, `runId`, `eventId`, `deliveryId`; no raw HTML/PII/tokens.

## 09 | Alerting and notification delivery

### MVP channel design
Email arrives even if you are not on the dashboard. Use Resend transactional messages from a verified sender domain; initially send only to Joshua's verified address (obtained from the signed-in account or explicitly verified). No mass mailing, unverified arbitrary recipients or retailer credentials. Each event remains in the in-app feed regardless of channel failure. Alert copy is factual: retailer, type, product/color/size if known, detection time in America/New_York, observed price if known, product link, preferences link. Do not claim availability is guaranteed when the user clicks.

**Example email** (illustrative data, not an actual drop)
```text
Subject: Fabletics - new men's product detected
New product: Example Training Tee
Detected: 10:31 AM ET | US catalog
Observed price: $39.95 (if available from source)
View product: [approved canonical product URL]
Manage alerts: [your app /settings/notifications]
Prices and stock may change after detection.
```

### Delivery lifecycle and exactness
`PENDING -> SENDING -> SENT` (provider accepted); optionally `DELIVERED` from validated provider webhook. Other terminal status: `SUPPRESSED`, `FAILED`, `UNKNOWN_SEND`. Retryable failures move to `PENDING` with backoff and `next_attempt_at`. Distinguish “accepted by email provider” from “delivered to inbox.” Avoid promising exactly-once network delivery; implement at-least-once processing with idempotent persistent intent and provider controls.

- [ ] Implement `NotificationProvider.send(delivery): Promise<ProviderResult>`; pass only validated DTOs. Email provider uses Resend. Add a dev/test provider that records in memory or local logs without sending real mail.
- [ ] Durable unique delivery `(event_id,user_id,channel_id)` ensures overlapping user rules do not send multiple copies. Separate test delivery IDs; rate-limit test messages and user-triggered actions (e.g., 3 per hour initially).
- [ ] Set provider idempotency key derived from immutable delivery UUID, identical across retries. Store first-send time, provider ID, payload hash and provider window; retry ambiguous timeouts only while provider's deduplication contract still applies. Do not auto-resend an ambiguous send after that window; mark `UNKNOWN_SEND` and offer operator review with audit. Verify provider documentation before enabling.
- [ ] Retry transient network/429/5xx within provider rate limits; permanent invalid recipient/domain errors go to failed/suppressed. Backoff with jitter and maximum attempts (initial 5); no continuous retry loops. Pause channel on repeated hard bounces or rejected addresses.
- [ ] Suppress disabled channels and unsubscribed rules before sending. Allow one-click rule disable in app, authenticated preferences, global pause, and optional notification quiet hours/digest later; instant alerts default to no quiet-hour restriction only if user chooses that behavior.
- [ ] If adding delivery webhooks, implement verified signature and replay protection using provider's documented raw-body verification; unique provider event ID, monotonic state transitions and restricted endpoint. Do not trust arbitrary inbound status. This webhook is optional for first MVP.

### Additional channels, later
- **Discord:** user-authorized webhook URL stored encrypted/server-only, validated against provider host and format; rate-limit sends and handle provider idempotency limitations. Rotate/delete compromised webhook; no unverified webhook destination.
- **Web push:** register service worker and permission workflow, generate VAPID keypair, store per-device subscriptions securely, handle expiry/revocation. iOS browser/device constraints must be verified; installable PWA may be needed depending on platform.
- **SMS:** only after cost, opt-in, opt-out and applicable messaging requirements are understood; no unsolicited marketing. Start with email rather than buying SMS infrastructure.

## 10 | Frontend / UI engineering

### UI routes and modules
Design a clean personal dashboard, mobile-first since alerts will often be opened on your phone. Build the Vite React SPA first, preserve a working tagged capstone with 4+ real React Router routes, then port shared components to the Next App Router. The SPA talks to a deterministic fixture API first; integrate the real authenticated server seam in Next. Do not maintain two production frontends or attach React Router to Next pages. Use Next layouts, Tailwind tokens and reusable components. Build with mocked data before integrating the actual API. Avoid overbuilding a component library; use native controls and accessible primitives where possible.

| Route | Components and responsibilities |
| --- | --- |
| `/login` | Auth form, error states, callback, logout; no open registration by default |
| `/dashboard` | Recent matched alerts, freshness, active monitor count, links to products |
| `/monitors` | Retailer cards, capability chips, source health, last successful scan, subscription status |
| `/monitors/[id]` | Source details, recent events, category availability and rule editor |
| `/alerts` | Filterable events, retailer, event type, sort/date, cursor-based pagination |
| `/alerts/[id]` | Product metadata, source link, detection time, availability confidence and matched type |
| `/settings/notifications` | Verified email channel, test alert, enabled toggle, delivery history |
| `/admin` (operator only) | Source status, pause, approved manual scan request, worker health; safe error details |

### Dashboard wireframe (illustrative)
```text
+------------------------------------------------------+
| Drop Tracker                 Monitors  Alerts  Gear  |
+------------------------------------------------------+
|  Active monitors: 1      Last successful scan: 10:31 |
|  New in 24h: 2           Worker: Healthy             |
+------------------------------------------------------+
| Fabletics (US / Men)       Active   Last check 10:31 |
| New products / colorways   30 min   Manage rule       |
| Nike                       Coming later               |
+------------------------------------------------------+
| Recent alerts               [Retailer] [Type] [Date]  |
| [img] New product        Example Tee     10:31 ET     |
| [img] Restock            Example Jogger  L   09:45   |
|                                        View product  |
+------------------------------------------------------+
```

### Design and implementation tasks
- [ ] Define Tailwind colors/typography, 8px spacing rhythm, light/dark support optional. Build `AppShell`, `Sidebar`, `MobileNav`, `StatCard`, `RetailerCard`, `StatusBadge`, `AlertCard`, `EventFilters`, `RuleForm`, `DeliveryStatus`, `EmptyState`, `ErrorState`, `Skeleton`.
- [ ] Design responsive layouts: desktop sidebar/top controls; mobile single-column list and accessible navigation. Make product link easy to tap; avoid autoplay or confusing duplicate links. Product images may use only permitted source images; use fallback placeholder if unavailable, restrict image domains and avoid proxying unauthorized assets.
- [ ] Compose data pages as authenticated Server Components. Client interactive forms use React Hook Form + Zod resolver and server validation. Narrow TanStack Query use to live status, mutations and cursor paging. Sync event filters to URL query params. Provide optimistic toggles only with rollback on error (or simply await mutation for MVP).
- [ ] Status semantics: Healthy = last valid scan within cadence + grace; Delayed = due but late; Degraded = recent failures; Paused = manually/automatically disabled; Never checked; Unsupported = event capability unavailable. Show last successful check independently from last attempt. UI must not treat an error as healthy.
- [ ] Rules: select retailer/source, allowed events, categories, size(s), colors, verified channel and enable/disable. Hide or disable unsupported filters, explain capability. Show effective poll interval, not unrealistic adjustable seconds. Save/Pause controls with loading and outcome feedback.
- [ ] Alert feed cards: retailer, event type, image if approved, name, detected time, color/size where known, optional price, direct canonical link; accessible labels. Use local time zone formatting via `Intl.DateTimeFormat`. No speculative release timestamp.
- [ ] Error/empty cases: no rules, baseline in progress, no matching alerts, worker offline, source blocked, email disabled, unauthorized/errors, empty feed. Never leak raw provider errors or private source internals.
- [ ] Accessibility: keyboard/tab order, semantic forms and buttons, visible focus, labeled inputs and icon buttons, sufficient contrast, loading status announced as appropriate, no color-only meaning. Test narrow mobile and desktop. Limit client bundles; no worker libraries in web imports.

### React capstone requirements integrated into UI tasks
- [ ] Vite SPA: 4+ accessible React Router routes (Dashboard, Monitors, Alerts, Settings) with working navigation, auth-appropriate fixture mode and a typed data source. Use useful route-level lazy-loading and route error boundaries.
- [ ] Zustand typed shared UI store persists only harmless UI preferences (never auth or API results); selectors limit rerenders. TanStack Query owns fetches, caching, loading/error/retry and invalidation. Explicit query keys, staleness and refresh policy; test both store and queries.
- [ ] Reusable, framework-neutral components in `packages/ui`: at minimum `RetailerCard`, `AlertCard`, `RuleForm`; add documented props, fixtures, variants and error/loading/empty states in Storybook, accessible keyboard stories and component tests. Use adapters for router-specific links.
- [ ] Tag the SPA evidence (`capstone/react-spa`), retain routes, Storybook static build and CI artifacts. Migrate shared feature components and client state into Next pages. Next app must show real Server Components / SSR, a validated route handler or server action handling a form, server-side data fetching with deliberate cache/no-store policy, and deployment.

### Frontend completion gate
Build with fake fixtures, then real server DTOs. Sign in using Cognito or guarded local fixture issuer, subscribe to Fabletics, change event rules, trigger a test message, inspect the recent activity and open an approved product URL. Validate at 375px / 768px / desktop, keyboard-only, and a real phone. No sensitive credentials in browser bundle/network responses or public logs.

## 11 | Security, compliance and reliability

### Threat model and mitigation checklist
| Risk | Control |
| --- | --- |
| Unauthorized retailer automation | Approve each source and cadence, respect terms/robots and bans, no captcha bypass; pause if uncertain |
| SSRF and hostile links | Approved source allowlist; validate URL scheme/hostname/path, every redirect and resolved IP; reject private/link-local/metadata IPs; restrict server egress; avoid arbitrary user URLs |
| Malicious retailer content | Parse text only, validate MIME/size/schema, escape UI output, isolated browser without credentials, restrict downloads and network destinations |
| User data leakage | RLS + server authorization, own channel/rule IDs, private no-store, no exposed worker DB role or shared cookies |
| Duplicate alert / race | DB unique keys, transactional outbox, fenced leases, provider idempotency; repeat fixture and concurrency tests |
| False positive on parse failure | Baseline and completeness gate; unknown != OOS, no inference from missing rows, parser version + health alert |
| Rate limiting & traffic spikes | Per-origin limits, jitter, bounded pagination, backoff and Retry-After, controlled manual checks |
| Credential exposure | Secrets manager, least privilege, TLS, rotate keys, scrub logs; never commit `.env` or screenshots with tokens |
| Unbounded resource use | Timeouts, request/response size limits, queue limits, browser memory cap, scheduled retention and budget alerts |
| Lost jobs / failed deploy | Durable DB due/outbox state, reconciliation, backups/restore drills, health checks and rollback |

### Privacy and source policy
Only collect data needed for personal alerts; never store retailer login credentials or session cookies unless explicitly authorized and separately designed. Do not collect unnecessary customer/user data. Store immutable audit events without raw PII, and verify recipient before enabling delivery. Use provider opt-out/disable controls, access/deletion process and retention rules. Approved public product URLs may be linked; use product metadata and images only consistent with source permissions. No fake browser identity rotation, proxy rotation or automated purchasing. This plan intentionally does not assume any named retailer allows scraping or expose private API endpoints.

### Non-functional targets (engineering targets, not guarantees)
- 95% of successful scan cycles finish within their effective interval over a seven-day controlled test (excluding allowed backoff, explicitly tracked); alert if freshness exceeds 2 intervals.
- Dashboard should load recent feed in under 2 seconds under private-user normal conditions; measure staging p95 rather than claim a production SLA.
- Matching email enqueued within one minute of validated event and attempted promptly when worker healthy; total detection delay is bounded by allowed cadence, retries, queue backlog and source publication lag.
- A repeated identical observation does not generate additional event or delivery rows. Duplicate workers cannot commit a stale lease. Every delivery has auditable state.
- Recovery targets: DB backup/recovery point depends on chosen provider plan; document actual RPO/RTO from hosting tier and practice restore. Initial target RTO <= 4h, not contractual guarantee.

## 12 | QA and testing strategy

### Test pyramid
| Test layer | Tools / what to validate |
| --- | --- |
| Unit | Vitest: normalization, price conversion, IDs, filter matching, event rules, time/backoff, Zod schemas |
| Adapter contract | Vitest with sanitized stored fixtures: known data, variants, pagination, changes, parser failures, rate-limit parsing |
| DB integration | Local Compose + real Postgres/Prisma: migrations, constraints, RLS, row locks, concurrent diff/outbox, cross-user auth |
| Queue integration | Local real Redis/BullMQ: recurring dispatch, lease expiry, retry, failure, enqueue-commit gap, worker restart |
| API integration | Supertest with Express + Next running, local DB/test issuer: CRUD, unauthorized, invalid payload, filtering, cursor and rate limit |
| Component | Testing Library + jsdom: rule form, status badges, empty/errors, accessibility interactions |
| E2E | Playwright test Chromium: login, baseline, fake new drop, delivery capture, visible event, rule disable |
| Production smoke | Approved retailer read-only controlled scan, test email, status heartbeat, staging/prod deploy and rollback |

### Required scenario matrix
- [ ] Baseline contains 20 known products -> no alerts; same complete scan twice -> zero changes.
- [ ] Add one new product -> one product event and exactly one matching delivery row; same scan/job retried -> no duplicate.
- [ ] Existing product + new color -> one colorway event; new product with multiple initial colors -> one product event, not multiple color events.
- [ ] Confirmed size L OOS -> in stock -> one restock alert for matching L rule. Unknown -> in stock, product absent, stale OOS, unsupported size -> no false restock.
- [ ] Two overlapping rules for one recipient -> one delivery/channel; another user with matching subscription -> own delivery only.
- [ ] Concurrent scan, job duplicated, lease lost, scan completes out of order -> only current valid lease commits; no duplicate events.
- [ ] 429/Retry-After, 403, timeout, malformed page, locale changed, challenge page and suspicious empty catalog -> no false event, safe backoff/pause and visible health.
- [ ] Restart after persist-and-before-enqueue; Redis queue loss -> due/outbox reconciler reconstructs pending work without new duplicate event rows.
- [ ] Provider 429/5xx -> retry; permanent failure -> failed status; ambiguous timeout -> same idempotency key within verified window; expired ambiguity -> human review.
- [ ] User A cannot read/edit user B's rules, channels, deliveries or unauthorized source via HTTP or direct application DB role. Test invalid channel ownership and direct DB grants/RLS.
- [ ] Disable rule/channel/source while queued -> no delivery or source fetch after recheck; already dispatched network sends may not be retractable (document).
- [ ] Staging fixture run verifies real Cognito JWT/RBAC, private Express API and RDS through authorized private CI; no external retailer traffic; real alerts restricted to test recipient; actual source monitoring disabled in CI.

### Quality capstone gates
- [ ] Record a before/after baseline on a consistent staging build, fixed device/network profile, synthetic fixtures, at least 3 runs per representative route (dashboard, monitors, preferences); record method and median. Compare LCP/CLS, TBT as lab responsiveness proxy, JS budget and interaction traces. Set a Lighthouse CI budget before improving code (initial LCP <= 2.5s, CLS <= 0.1, TBT <= 200ms, performance score >= 90; tune with recorded rationale). Document thresholds as project targets.
- [ ] Instrument web-vitals LCP/INP/CLS; aim for good LCP <= 2.5s, INP <= 200ms, CLS <= 0.1. Lighthouse navigation does not measure real field INP. Exercise representative interactions, capture measured INP with web-vitals and appropriate testing; label local/synthetic/private-user data, sample size and limitations. Do not claim field p75 conformance without sufficient representative field data.
- [ ] Run axe-core via @axe-core/playwright on key routes and error/dialog/form states; explicitly configure supported WCAG 2.2 A/AA and earlier applicable rule tags. Fix findings and archive reproducible report. Automated checks alone do NOT establish WCAG 2.2 AA.
- [ ] Record manual keyboard-only, zoom/reflow, focus/error behavior, contrast and screen-reader checks (VoiceOver + Safari or NVDA + Firefox/Chrome). Review all applicable WCAG 2.2 A/AA criteria and document remaining gaps/limitations before claiming conformance.
- [ ] Save `docs/quality/before-after.md`, Lighthouse runs, web-vitals sample, axe report, manual checklist and screenshots; include rationale for improvements and remaining issues. CI on every push runs unit, component, E2E, accessible page scans and repeatable lab checks (staging/fixture mode; do not contact retailers).

### Testing workflow
Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, local integration, SPA/web/API/worker builds, Storybook build, browser E2E, axe and Lighthouse checks before merging. Set CI to run on every push (and pull request). Target high coverage of event detection, idempotency and authorization code; require all scenario cases rather than relying purely on percentage. In CI start isolated DB/Redis, apply migrations, seed synthetic retailer data and use mock Resend/sender. Never use live retailer pages as repeatable CI fixtures. Run controlled staging monitor with permission only after test suite passes. Match browser binary/package versions in CI.


## 13 | Cloud architecture and AWS infrastructure

### AWS ladder progression
| AWS rung | Hands-on work and acceptance |
| --- | --- |
| Foundations | Deploy a first minimal container workload on approved AWS account/region using Terraform/EKS; prove HTTPS/health, logs, AWS CLI role and clean teardown. |
| Associate | Implement multi-tier AWS architecture: VPC public/private subnets across two AZs; ALB, private app services, RDS, cache, IAM, sizing, networking and autoscaling decision. Prove only intended tier is reachable. |
| Architect | Produce actual reference architecture + Well-Architected review, cost and reliability tradeoffs, multi-account/landing zone proposal, network/governance/DR recommendations and restore drill evidence. Clearly mark proposed vs deployed. |
| CI/CD | Demonstrate authored GitHub Actions + Terraform pipeline with plan on PR, approved apply on merge; tested container images, immutable promotion, secrets, environments, smoke tests and audited rollback. |

This ladder does not require buying all certs or deploying an enterprise landing zone for a personal app. Confirm reviewer acceptance of a documented reference architecture and local/staged capstone progression; actual AWS deployment evidence is mandatory for the Foundation and multi-tier capstones.

### Infrastructure design: dev and staging are independent
| Environment | Deployment / boundary |
| --- | --- |
| Local + CI | Compose Postgres and Valkey, fixture issuer/sender, kind cluster, synthetic data. No AWS or live source required on every push. |
| AWS dev | Isolated Terraform root/state, own VPC, account-scoped IAM, Cognito, EKS, RDS, cache, logs and secrets, mocked or approved limited source. First workload then multi-tier implementation. Short-lived by default. |
| AWS staging | Distinct VPC/cluster/RDS/cache/Cognito/state/roles from dev; same modules, fixture-based acceptance and one approved source canary/test sender only. Require reviewer/owner approval of live mode. |
| Optional production | Separate state/account/region or isolated root, always-on resources, backups/on-call/alerts; only after approval and cost review. Not needed to prove two-environment capstone. |

Prefer separate AWS sandbox accounts for dev/staging if you have authorized access. If only one account is available, separate VPCs, namespaces/clusters, IAM role/resource boundaries, KMS/state paths and no default cross-environment access. Document account separation as a recommendation, not a completed landing zone. Use a single approved US region such as us-east-1 after checking service availability, data location, price and quotas. Deploy environments concurrently only long enough to demonstrate isolation if budget permits; otherwise deploy sequentially from their independent roots, preserve plans and actual evidence and confirm rubric accepts sequential evidence. Destroy nonessential resources via controlled Terraform; preserve durable state and evidence. No console configuration edits.

### AWS service inventory and design tasks
| Service | Plan and constraints |
| --- | --- |
| VPC | Two AZs minimum; public ALB and NAT subnets; private app/CodeBuild subnets; isolated DB/cache subnets; route tables, VPC DNS, no public RDS. NAT for approved outbound requests, endpoints where justified. |
| EKS | Private control-plane endpoint, standard-support K8s version, managed EC2 node groups in private subnets, node scaling limits, control-plane logs. Default no public SSH. |
| ECR | Per-service repos (web/api/worker/migration) immutable image tags/digests, encryption, enhanced scanning or Trivy + retention. |
| ALB + ACM + DNS | Public HTTPS only (HTTP redirect); ingress points to web; API and worker ClusterIP only. ALB target health, allowlist/WAF optional risk/cost-based. Validate certificate DNS via Terraform if managed; external domain verification is an authorized prerequisite. |
| RDS PostgreSQL | Private DB subnet group, encrypted storage/backups, security group restricted to API/worker/migration pod SG/approved private runner. Staging single-AZ allowed as explicitly non-HA; reference production Multi-AZ, backups/PITR and tested restoration. |
| ElastiCache Valkey | Cluster mode disabled, TLS/auth, compatible BullMQ commands, noeviction parameter, dedicated role/key namespaces for jobs and sessions. Use replica/backups where budget permits. Redis queue loss recoverable from SQL; do not claim AOF or exactly-once managed persistence. |
| Cognito | Private invite-only pool, per-env app client, code + PKCE, groups USER/OPERATOR, short-lived JWTs, approved URLs; least-privilege access. |
| IAM + Pod Identity | GitHub OIDC deploy role, separate read-only plan and apply roles, private CodeBuild roles, EKS access entries/RBAC, per-workload service accounts and pod roles, no node-wide broad secret permissions. |
| Secrets Manager/KMS | Service-specific secret paths, encrypted credentials/keys, rotation and restricted identity; RDS master password managed by AWS. Separate runtime/migration principal. |
| CloudWatch/CloudTrail | Structured logs and metrics, alarm SNS/operator channel, CloudWatch log retention; audit of cloud changes. Budget and cost alarms with tag/owner. |
| S3 state/artifacts | Private blocked-public-access bucket, versioning, encryption, restrictive env key paths and native state locking; evidence artifact store lifecycle. |
| CodeBuild | VPC-connected trusted executor for Helm Terraform plans/applies against private EKS endpoint, migrations and internal smoke tests. Private network + NAT/endpoints, restricted roles/logs. |

### Multi-tier communication matrix (least privilege)
| From -> to | Allowed path |
| --- | --- |
| Internet -> ALB | HTTPS 443 only; optional redirect port 80 |
| ALB -> Next web | Specific health/app target port; SG restricts source to ALB |
| Next -> Express | Service DNS/ClusterIP over private network, fixed URL, forwarded JWT; no public API |
| Next -> Redis session | TLS, dedicated restricted ACL, encrypted session values; no queue or DB access |
| API/worker/migration -> RDS | TLS 5432 only from allowed pod/runner SG; DB role separation and RLS |
| Worker -> cache | TLS to queue endpoint, dedicated ACL; no session key access; use pinned supported commands |
| Worker -> internet | Approved retailer origins and email provider only per app allowlist; timeouts and minimal allowed egress. Browser sandbox/isolation, no AWS metadata credentials in browser context. |
| CI -> AWS/EKS | GitHub OIDC for AWS APIs; CodeBuild VPC executor for private EKS/DB; no public cluster endpoint or shared long-lived keys |

Use EKS VPC CNI network policy enforcement and Security Groups for Pods where supported by selected instance/CNI versions; use compatible standard enforcement mode for both; test default-deny and exception paths. If pod SG unsupported in a local cluster or node type, validate restrictive source SG and network policies as compensating defense; do not claim pod-level isolation without proof. DNS, certificate/JWKS, telemetry and identity egress must be intentionally permitted. NetworkPolicy cannot enforce arbitrary external DNS hostnames by itself; add app source allowlist and controlled egress, optional vetted domain proxy. Never open database/Redis publicly. Separate admin access via vetted private runner and authorized SSM/VPN if needed.

### Reference architecture deliverable (AWS Architect)
Write docs/architecture/aws-reference.md plus architecture and dataflow diagrams, explicit review against all six Well-Architected pillars: operational excellence, security, reliability, performance efficiency, cost optimization, sustainability. Include decision table (EKS vs ECS vs managed PaaS, RDS vs alternatives, single-AZ vs Multi-AZ, NAT vs endpoints, Valkey vs SQL-only queue), AZ failure, RPO/RTO target vs measured restore, autoscaling/quotas, cost model, incident runbook, IAM least privilege, audit logs and service ownership.

Add conceptual enterprise extension: organizational units, separate logging/security and workloads accounts, account factory/landing zone, centralized IAM federation with permission boundaries/SCPs, centralized CloudTrail and GuardDuty where approved, cross-account artifact promotion, private network transit/peering, data classification and DR strategy. Mark reference-only recommendations; do not impersonate a deployed multi-account production environment. Demonstrate an actual restore in a disposable environment and record time/result; do not destroy the source database to test.

## 14 | Kubernetes and container engineering

### Container build
- [ ] Three primary deployment images (web, api, worker) plus distinct migration job image if needed. Multi-stage pinned Node Linux base, pinned pnpm, frozen install, workspace build, generated Prisma client, runtime production artifacts only. Next standalone output if compatible, compiled API/worker, non-root UID/GID and minimal privileges. Runtime start handles SIGTERM and logs stdout.
- [ ] Avoid unsafe browser launch flags; browser worker only if approved: matching Playwright/Chromium and Linux dependencies, separate Deployment with isolated service account (no useful cloud identity credentials), restrictive egress, sandbox/UID, memory/CPU, timeout, one browser concurrent. Check chosen container sandbox support; if unavailable no browser adapter on that host. Static HTTP default.
- [ ] Scan image, generate SBOM if tooling supports, avoid secret build args/env/logs, immutable digest promotion. Use local Compose for database/cache and local kind for Kubernetes tests. Keep local image loader or local registry private.
- [ ] Build probes: HTTP health (process liveness), readiness (appropriate dependencies/initialization), startup where slow. Worker readiness exposes queue/DB checks, no sensitive values. Liveness must not restart for every dependency outage; graceful shutdown stops acquisition, closes worker/DB/browser within termination grace. 
- [ ] API and web stateless aside from external session; worker uses shared locks and leases to scale safely. Resource requests/limits based on observed CPU/memory; initial HTTP worker small, browser not deployed by default. Set pod security restricted, read-only filesystem where compatible, temporary dirs as needed, drop capabilities and no privileged host mounts.

### Helm and Kubernetes resource inventory
| Resource | Design |
| --- | --- |
| Namespace | Per deployment environment (dev/staging independently), named release, restricted service accounts |
| Deployment/web | 1 initial replica in capstone, 2 production HA target; Next app port, rolling update, readiness/liveness/startup probes |
| Deployment/api | Private ClusterIP, stateless Express API, independent scaling/RBAC |
| Deployment/worker | One initial replica, queue-safe horizontal scaling only after fencing tests; avoid HPA purely on CPU for queue-dependent work |
| Services | web (ALB target) and API ClusterIP, worker health internal only; never expose Postgres/cache as public Service |
| Ingress | AWS Load Balancer Controller installed via pinned Helm, web-only HTTPS ingress/ACM, appropriate annotations, target type and SG policy |
| ConfigMap | Non-secret source-independent settings, health port, safe defaults; actual source config owned by DB |
| Secret refs | Secrets Store CSI Driver + AWS provider via scoped pod identities, private secret files; rotation and restart policy; no secrets in Helm values/git |
| Job/migration | One controlled migration execution with migration-only credential and bounded timeout. CI awaits success before rolling web/API/worker; not run at every startup. |
| NetworkPolicy | Default deny + minimal ALB/from web/API/worker/data/DNS/identity egress allowances; validate CNI enforcement |
| RBAC/ServiceAccounts | Distinct per app and deploy runner; no cluster-admin app pods; explicit EKS access entries / roles |
| HPA/PDB | Demonstrate meaningful API/web HPA and rollout; enable metrics server/appropriate addon. PDB only with enough replicas and actual availability objectives; queue lag metrics for worker later |
| Config/observability | CloudWatch logging + metrics, resource telemetry, heartbeat monitoring, optional OpenTelemetry after MVP |

### Local and AWS Kubernetes tasks
- [ ] kind cluster in local environment; apply Helm chart with synthetic fixtures and local DB/Redis inside isolated test environment or reachable via explicit dev networking. Local test values differ from cloud managed dependencies; never use production secrets. Validate deployment, pod health, service routing and chart template/lint.
- [ ] Demonstrate pods, Deployments, Services, ConfigMaps, ingress, Helm revision and RBAC; test failure (delete disposable worker pod, observe reconciliation, no duplicate alerts), restart, rolling update and rollback. Show scaling and troubleshooting (logs, describe, events and resource metrics).
- [ ] AWS EKS deploy the same app/chart with AWS-specific values. Terraform provisions cluster and Terraform Helm provider controls chart release in approved private workload pipeline; kubectl read-only diagnostics or local kind only, no manual cloud kubectl apply/edit in capstone environments.
- [ ] Run synthetic and approved staged E2E, confirm private API/data tier unreachable externally. Evidence: Helm values non-secret, rendered manifest excerpts, kubectl get/describe/status screenshots sanitized, rollback and scale proof, CI log, repo commit/tag.
- [ ] Verify EKS managed addons/CNI/CoreDNS/kube-proxy, Pod Identity Agent, metrics and cluster autoscaling choices independently; pin compatible Kubernetes/Helm add-on versions and upgrade plan. Control-plane support dates and real costs reviewed before apply.

## 15 | Terraform, governance and CI/CD

### Reusable modules and state (Terraform capstone)
| Module | Inputs / outputs |
| --- | --- |
| network | Environment, CIDRs, AZs, NAT/endpoints, subnets/route tables, security groups; output VPC/subnet/SG IDs |
| data | Private RDS and ElastiCache, encryption/backup/parameter policy, SG associations, secret ARNs; output internal endpoints only |
| eks | Cluster, managed node group, addons, private endpoint, logs, access entries, pod identities; output cluster endpoint/name |
| identity | Cognito pool/client/groups, callbacks, least privilege IAM/pod roles, state/deploy role policies |
| delivery | ECR repos, private CodeBuild executor, S3 evidence/artifacts, role trust |
| observability | CloudWatch retention, alarms, AWS Budgets, CloudTrail audit as approved |

At least two genuinely reusable modules *both called by dev and staging*; plan includes six explicit modules to demonstrate separation. Define inputs/outputs, validation, sensible secure default, module README, version constraints, environment-specific tfvars and tags. Limit output secrets. Separate state keys per environment and layer (foundation/workloads) and restrict identity to allowed keys. Do not use Terraform workspaces alone as security boundaries. Commit .terraform.lock.hcl; pin Terraform and AWS/Helm/Kubernetes providers; review provider updates. No console-created infrastructure drift.

### Bootstrap + remote state
- [ ] Initial authorized AWS account/IAM access requires account owner, MFA, billing permission and approval. Use a one-time audited bootstrap root via CLI with temporary role to provision S3 state bucket, encryption, public-access block, versioning, OIDC trust and least-privilege plan/apply roles. Start local state only for bootstrapping; migrate securely to remote state, never commit state or plan binaries. Document any account prerequisites outside project scope; no manual console resource changes.
- [ ] Use supported Terraform CLI S3 native locking (`use_lockfile = true`); example key `drop-tracker/dev/foundation.tfstate`, staging separate. S3 encryption/KMS policy, TLS-only, versioning, restricted IAM paths, lock object permissions, access logging/audit and retention. DynamoDB locking is deprecated in modern backend; select S3-native with assessor approval and pin version supporting it. If reviewer explicitly requires DynamoDB, verify a still-supported locking configuration and document deviation rather than use deprecated blindly.
- [ ] Minimum remote configuration illustration (actual bucket/region/key supplied at bootstrap):
```hcl
terraform {
  backend "s3" {}
}
# backend.hcl (non-secret actual values upon provisioning)
# bucket       = "approved-state-bucket"
# key          = "drop-tracker/dev/foundation.tfstate"
# region       = "us-east-1"
# encrypt      = true
# use_lockfile = true
```
State may contain sensitive attributes even marked sensitive; avoid placing secret values in resource args/output where provider allows write-only/ephemeral/managed inputs. If a resource still records sensitive auth material, document exposure, protect encrypted state and access, rotate credentials; never export state or unredacted plan to PR logs/artifacts. Secret containers/permissions are Terraform; controlled CI secret injection/DB role initialization handles values without console changes. RDS master credential is managed by AWS; API/worker role secrets provisioned by restricted private bootstrap job; never run app as master.

### GitHub Actions and two-layer private execution
Foundation Terraform uses AWS API from GitHub-hosted runner with short-lived OIDC assumed role, repo/environment-bound trust, explicit token permissions and no static AWS key. It creates the network, cluster, data services, IAM and private CodeBuild projects. The EKS API endpoint is private; do not assume public GitHub runner can access it. Workload Terraform root (including Terraform helm_release or Kubernetes provider for addons/policies/application) executes inside the corresponding VPC CodeBuild runner. Configure via foundation first, then run workload pipelines. GitHub can trigger private jobs using constrained role and poll results. Separate runner roles, state prefixes and apply permissions, restrict build source/commit, no arbitrary untrusted PR code with privileged AWS identity. Treat pipeline trust as system security boundary; validate source revision and use protected workflows/environments.

| Trigger / workflow | Required actions and proof |
| --- | --- |
| Every push/PR app CI | Frozen install, lint, typecheck, unit + integration with DB/cache/test issuer, Storybook build, Playwright and axe on real fixture UI, Lighthouse lab, no external live requests |
| Trusted infra PR plan | terraform fmt -check, init/validate, TFLint, Checkov, reviewed plan per affected dev/staging foundation/workload root. Private workload plan via CodeBuild after cluster exists. Post redacted summary and restricted plan artifact, no credentials. |
| Merge to protected main | OIDC environment role, approval gate/cost check, replan exact reviewed merged commit (compare for drift/surprises, reauthorize material changes), serialized apply with state lock; foundation before workload. Retain apply output and commit SHA. |
| App release | Build/test images once, scan, push ECR immutable digest; update approved release manifest/TF variables via reviewed PR; private workload apply Helm by digest. Run compatible Prisma migration job once using migration identity, wait success, then rollout; smoke tests actual private API and web; promote same digests to staging with approval. |
| Failure / rollback | Halt on test/security/plan/approval/migrate failure. Roll back via prior app digest in reviewed IaC release; do not manually edit cluster or destructive schema rollback. Reconcile state and inspect health, forward fix compatible DB migrations. |
| Scheduled ops / teardown | Drift read-only terraform plan, budget review, expiring environments destruction via reviewed Terraform target plan and approval, retain state/config/evidence, protect critical data backups. |

For private workload CI, do not expose K8s endpoint or DB to GitHub runner. CodeBuild must have private subnet access, allowlisted network egress (NAT/endpoints) plus scoped EKS access entry/RBAC, ECR/Secrets/S3/log access as needed. Use job type plan vs apply, no high-privilege credentials for untrusted branches. Run migration separately inside VPC/private approved job with generated Prisma client and migrated schema, image pinned digest. Guard pipeline to ensure old app tolerates schema changes; use one active migration at once and capture logs. Infrastructure and cloud app updates via versioned Terraform/Helm release roots (no manually applied YAML); local kind intentionally uses Helm/kubectl. Confirm reviewer accepts CI-managed secret value injection and migration commands as data/application operations, not console infrastructure edits.

### Governance, policies and capstone evidence
- [ ] IAM in code: least privilege roles for plan/deploy/private runner and pod identities. Scope OIDC subject and audience to repo and protected environments. No broad wildcard rights unless necessary, justify documented scope; no kube cluster-admin for app workloads.
- [ ] Encrypt at rest and in transit; restricted private VPC RDS/cache SG, no public DB, audit access, verify connection from API authorized pods and disallowed path test.
- [ ] Terraform modules called by both env roots; capture module graph and actual state locking test in safe environment (two serialized operations or controlled lock proof; avoid unsafe concurrent apply).
- [ ] TFLint + Checkov zero high-severity findings in all in-scope configurations, including module usage, Kubernetes/IAM and resolved plans where supported. Require no failed checks by default, or review documented non-high findings only when policy permits. Verify severity metadata; don't pretend severity filter passed if data absent. No suppressed unresolved high findings; record test version/config/report with CI log.
- [ ] Remote state independence and encryption/versioning, locking, reviewed plan/apply, resource inventory proving separate dev/staging deployment and no console configuration changes. CloudTrail and GitHub run logs capture trace. Secure teardown incl ALB, NAT, EKS, nodes, RDS/cache, EIP, volumes, log retention, snapshots and budget.
- [ ] Document multi-AZ/data backups, restore rehearsal, drift remediation via PR, reference architecture recommendations and actual costs vs targets.

### Environment variables (names only)
```dotenv
# Web server only
APP_BASE_URL=
INTERNAL_API_URL=http://drop-tracker-api:8080
COGNITO_ISSUER=
COGNITO_CLIENT_ID=
SESSION_REDIS_URL=
SESSION_KEY_FILE=
# API server only
DATABASE_URL_FILE=
COGNITO_USER_POOL_ID=
COGNITO_CLIENT_ID=
AWS_REGION=
API_PORT=8080
# Worker only
DATABASE_URL_FILE=
QUEUE_REDIS_URL_FILE=
RESEND_API_KEY_FILE=
FROM_EMAIL=
APP_BASE_URL=
WORKER_PORT=8081
SCAN_CONCURRENCY=2
BROWSER_CONCURRENCY=1
SCAN_ENABLED=false
NOTIFICATION_MODE=mock
LOG_LEVEL=info
```
Use OIDC/Pod Identity role credentials, no AWS_ACCESS_KEY_ID/SECRET as app env. K8s config maps for nonsecrets, Secrets Manager + CSI files for credentials, CI accesses authorized secrets read-only with short-lived role; local .env excluded from Git. DB migration credentials separate. Verify actual provider token/secret rotation and reloading policy. Never use NEXT_PUBLIC_ for any secret or OAuth token.

## 16 | Implementation backlog, budget and effort

### Discipline-by-discipline milestone table
Focus estimates, not training hours or contractual quotes. Avoid parallel rewrite; preserve tagged SPA proof and adapt shared components. The core deliverable is real product behavior plus 12 Rung 3 evidence sets.

| Phase / discipline | Implement | Exit gate | Hours |
| --- | --- | --- | --- |
| 0 Product discovery | Fabletics approval, fixtures, requirements, caps | Go/no-go source and checklist | 3-8 |
| 1 Repo / foundation | pnpm, Compose, TypeScript tooling, scripts/CI | Local app + API + worker start | 6-12 |
| 2 Data / auth | Prisma schema/migrations, DB roles/RLS, Cognito flow/test issuer | Persistent store, JWT/RBAC proof | 12-22 |
| 3 Domain / monitoring | Strict TS library, Fabletics adapter, normalization + diff tests | Typed package + baseline/diff proof | 10-20 |
| 4 Server-side worker | BullMQ scheduler/leases, transaction + outbox/retry | Restart/repeat recover safely | 12-22 |
| 5 Backend API | Express, routes, Zod/JWT roles, Supertest, docs | Real persistent REST and isolation | 12-22 |
| 6 React SPA / UI | 4+ routes, Zustand/Query, stories, tests | Tagged independent React capstone | 10-18 |
| 7 Next frontend | Port shared UI, OIDC BFF, SSR/form server seam | Next server seam connected to API | 10-18 |
| 8 Notifications | Resend test sender, idempotency/retries/history | No duplicate delivery, safe failure | 5-10 |
| 9 QA / quality | Full test suite, axe manual review, Lighthouse/INP reports | Passing CI and before/after audit | 13-24 |
| 10 Containers / Kubernetes | Images, Helm, local kind, probes, RBAC, scale/recovery | Local K8s working evidence | 8-16 |
| 11 AWS foundations / design | First workload; VPC/tiers, IAM/region/cost plan | Foundation proof and multi-tier design | 10-20 |
| 12 Terraform / automated delivery | State, modules, dev/staging, OIDC, policy, CI/CodeBuild | Plan/apply logs, zero high findings | 18-34 |
| 13 EKS cloud validation | Real multi-tier deployment, migrations, auth, monitoring, rollback | AWS dev+staging evidence | 12-24 |
| 14 Architecture / evidence | Reference architecture, Well-Architected review, restore drill | 12 criterion evidence sets | 6-12 |
| 15 Slide Deck (last) | PPTX, ADRs, diagrams, actual data, demo, caps | Review-ready final presentation | 8-14 |
| Total | 12 core targets + real AWS + final deck | Evidence, not assumed credits | 155-296 |

At 15 hours/week, approximately 11-20 weeks (155/15 to 296/15, rounded up). At 8 hours/week, 20-37 weeks. Significant additional time may be needed for AWS/Terraform/Kubernetes learning, organizational approvals, capstone reviewer feedback or unavailable retailer inventory. Modules/coursework and cert exams are separate. Each extra approved retailer 4-16+ additional hours once the adapter framework is stable.

### Sequential milestone checklist
- [ ] P0-01 Validate permitted Fabletics source/cadence and data; sign off Node/AWS track with reviewer; archive rubric and create evidence matrix. Obtain cloud budget approval (not now).
- [ ] P1-01 Set repo/workspace and local Compose, scripts, CI push + PR. No live provider secrets in code. Begin ADRs.
- [ ] P2-01 Prisma schema + migrations, DB constraints/policies, fixture data, role and cross-user tests; configure test issuer, actual Cognito in AWS later.
- [ ] P3-01 Domain typed utility, exports/no-any tests and fixture adapter; stable IDs/diff; approved source dry-run only when allowed.
- [ ] P4-01 Background worker queues, scheduler, leases, event transaction, outbox, retry/reconcile, health.
- [ ] P5-01 Express typed REST CRUD with real Postgres persistence, JWT RBAC, Supertest auth/DB tests and OpenAPI; no Next-only substitution.
- [ ] P6-01 Build Vite SPA with 4+ Router routes and 3+ reusable Storybook stories; shared Zustand UI and TanStack Query cache; retain tests and tag before Next migration.
- [ ] P7-01 Next SSR, private Express BFF, server validated form, deliberate caching, OIDC PKCE server session; integrate UI and typed contracts.
- [ ] P8-01 Verify mock sender to real event then Resend verified test recipient; retry/dedupe and preference gates. No actual send until approved.
- [ ] P9-01 Before/after quality baseline, fix issues, manual WCAG evidence, axe and web-vitals/LHCI; CI tests on push; security tests on all layers.
- [ ] P10-01 Build immutable images, Helm chart, kind local workload, service/ingress policies, scale and restart proof.
- [ ] P11-01 AWS bootstrap with Terraform after owner approval; first minimal workload on secure dev EKS using the initial foundation root and a private Terraform-managed Helm workload release. Capture first-workload proof; refactor foundation into reusable modules at P12 using reviewed moved blocks/state-aware migration without destroying data. Assess costs/teardown.
- [ ] P12-01 Build/reuse network/data/eks/identity/delivery/obs modules, distinct dev/staging roots with remote S3 locking; TFLint/Checkov, OIDC and plan on PR/apply merge. Foundation first; VPC CodeBuild workload root and migration pipeline next. Never click-create cloud resources.
- [ ] P13-01 Dev/staging multi-tier EKS: real web/API/worker, private RDS/cache, Cognito groups/test users, HTTPS; verify migrations, rollback, scale/health, logs and access denial. Enable only one approved monitor/canary and fixture/test sender. Archive actual evidence. Destroy disposable environments via reviewed plan; no running spend without approval.
- [ ] P14-01 Produce Well-Architected reference, ADRs, backups/restore test, cost review; map exact 12 capstone criteria incl evidence and reviewer status. No certifications counted.
- [ ] P15-01 Slide Deck last: editable .pptx, choices vs alternatives, evidence per capstone, demo, architecture, data/results/limitations.

### AWS cost planning and guardrails
AWS is materially more expensive than the prior lean PaaS design. Verified official EKS standard-support cluster fee is $0.10 per cluster-hour (roughly $73 for 730 hours), extended support $0.60/hour. That fee alone excludes nodes, RDS, cache, NAT, ALB, storage, logs and transfer. Always-on two standard clusters alone are roughly $146/month before other charges. Use the official AWS Pricing Calculator with chosen region, instance types, utilization, retention, number of AZs and actual plans before any apply; do not treat the following illustrative budget allowances as quotes.

| Component | Illustrative 1 active env / month | Assumptions / cost drivers |
| --- | --- | --- |
| EKS control plane | $73 | 730h standard support at verified published rate |
| Managed EC2 nodes / EBS | $35-100 | small dev node group; browser/HA/scale increases |
| RDS / storage / backups | $25-90 | small non-HA instance; production Multi-AZ more |
| ElastiCache | $15-60 | small compatible node/replica as budget allows |
| NAT / ALB / IPv4 / transfer | $45-130 | single lean NAT, ALB, public IP, traffic; AZ/HA changes |
| DNS, logs, S3/ECR/CodeBuild, identity/email | $12-55 | low traffic and short retention; usage and external sender vary |
| Rough one-env allowance | $205-508/month | excludes tax, training/certs, extra HA/browser/traffic/overage |
| Two equivalent envs always on | $410-1016/month | roughly double (some shared services); not a requirement to leave them running |

**Recommended cost approach:** local Compose/kind for most development; plan and price real dev/staging independently; use short-lived AWS learning/test deployments, overlap only with approval and enough time to prove the rubric, then controlled destroy. A persistent real-time shopping service requires persistent compute/data for that period. Optional later production cost optimization can reconsider simpler ECS/PaaS after capstone proof; don't switch architecture silently. Set AWS Budgets alerts and limits where practical; budgets are not guaranteed hard stops. Check orphaned resources after destroy, retain only required encrypted state/backups/evidence (those also cost). Never expose data or credentials to save money.

## 17 | Operations and expansion

### Operational runbook and monitoring
| Signal | Initial trigger | Action |
| --- | --- | --- |
| Worker heartbeat | 3 min stale | External alarm, check EKS pod readiness and logs; reconcile SQL due records |
| Source freshness | >2 effective intervals without valid scan | Inspect eligibility, queue, policy/parse failures; pause safely |
| Queue/DB | Backlog, Redis OOM/connection, DB pool exhaustion | Inspect CloudWatch metrics and RDS/Valkey, scale within budget; recover from durable due/outbox |
| Parse anomalies | Repeat invalid/sudden item count drop | Pause source; review approved fixture and parser, do not issue false events |
| Email | Provider rejects, ambiguous send, bounce | Pause affected destination; inspect dedupe window before retry |
| API/UI | Elevated 401/403, 5xx, latency | Diagnose auth/config/deploy; revert digest through approved IaC pipeline |
| AWS budget | Actual or forecast threshold | Inspect inventory, pause optional resource use and execute approved teardown |
| Backup | Scheduled restore exercise fails | Fix backup configuration, log actual RPO/RTO and re-test |
| Terraform drift | Unexpected plan | Investigate audit logs, remediate via reviewed code; no console hotfix |

Create CloudWatch log groups with bounded retention, structured IDs/run/event/delivery correlation, redaction, health dashboard, app metrics, external dead-man heartbeat. Monitor resource limits and queue lag, set budget and alarms. Test worker shutdown and pod restart. Control-plane support upgrade before extended price; update patch versions via reviewed plan. Document on-call, pause sources/sender, key rotation and incident response. Keep system alerts separate from product alerts. Recovery target RTO <= 4h for initial private service remains a target, not SLA; document measured recovery and actual RPO under chosen paid backup policy.

### Add another retailer
1. Approve source and conservative allowed cadence; determine locale/IDs/availability and public feed vs authorized page; do not assume same markup, member price or stock.
2. Adapter registry entry/fixtures, normalize and contract tests. Validate malformed/truncated/challenge responses and 429 cooldown; manual approved dry-run.
3. Create monitor and subscription, baseline without historic alerts, observe limited canary and delivery capture. Monitor costs/capability; enable email only on approval.
4. Add category filters, announcement feeds, watchlist, digest/web push/Discord if justified; ensure all source and privacy/notification policy protections. Scale worker independently before adding browser pool; cap traffic, use shared global origin limits.

## 18 | Capstone acceptance matrix and evidence

**12 targeted core Rung 3 capstones (5 frontend, 1 NodeJS, 4 AWS, 2 Core DevOps).** These are the chosen project objectives, not earned credits. The exact rubric came from the user-provided Engineering learning paths. Do not count optional JavaScript/Vue/Angular, other backend tracks, Azure, module builds or certifications. Node and AWS selection may require employer approval because the Backend rubric defaults to Python unless approved and Cloud provider is assigned by staffing; this is a user-confirmed project design, not evidence of formal track assignment.

| ID / capstone | Exact required evidence | Project deliverable and gate |
| --- | --- | --- |
| FE-01 TypeScript | Fully typed utility/module, zero any, exports, unit tests | packages/domain strict/no-any, typed public API/generics, tsc + Vitest reports |
| FE-02 React | 4+ Router routes, global state, TanStack Query, 3+ Storybook components, tests | apps/spa tagged snapshot, Zustand, Query, accessible stories and tests |
| FE-03 Testing | Unit + component Testing Library + real Playwright flow in CI every push | Fixture event + user subscription, CI logs, coverage + E2E reports |
| FE-04 Quality | Good CWV vs Lighthouse budget; axe + manual keyboard/screen reader WCAG 2.2 AA; before/after | Measured LCP/INP/CLS (label lab vs field), LHCI, axe reports, manual checklist and remaining gaps fixed |
| FE-05 Meta-framework | Server-rendered/static route, real form action/handler, server fetch/cache/boundary, deployment | Next SSR+BFF -> Express, private no-store user data; actual AWS hosted demo |
| BE-01 NodeJS | Express REST/GraphQL, validation, persistent Prisma/Mongoose DB, JWT + roles, integration tests, CI deploy | Express REST + Zod + Prisma/RDS + Cognito JWT/RBAC + Supertest, AWS deployment logs |
| AWS-01 Foundations | Deploy first workload | Real Terraform-provisioned dev workload + HTTPS/CLI/log evidence; no console edits |
| AWS-02 Associate | Multi-tier architecture | ALB -> EKS web/API/worker -> private RDS/Valkey, VPC/AZ/SG/IAM diagram and access proof |
| AWS-03 Architect | Reference architecture | Well-Architected review, decisions, network/governance/DR, multi-account conceptual extension, restore evidence |
| AWS-04 CI/CD | Automated pipeline | GitHub Actions OIDC, CI tests, Terraform plan PR/apply merge, private CodeBuild/Helm release, rollback record |
| DO-01 Containers | Containerized app on Kubernetes | Docker images, kind+EKS deployment, chart, probes, Services/Ingress/RBAC, scale/recovery demo |
| DO-02 Terraform | Secure dev/staging Terraform-only multi-env, 2+ modules, locked remote state, IAM, private managed DB, PR plan/merge apply, zero high Checkov | Reusable modules/env roots + S3 locks, scoped roles/SGs, actual AWS RDS and dev/staging deployment, pipeline scans and proof no console configuration |

### Evidence register and criteria
Maintain docs/capstones/matrix.md with exact requirement per row (split table into atomic criteria): ID, quoted/paraphrased rubric, implementation path, commit/tag, reproducible commands, report/demo link, date, reviewer, status planned/in progress/verified/accepted/out of scope. Verified only with proof, accepted only after assessor review. Retain sanitized images/logs and reproducible data; avoid secrets, PII, unapproved raw retailer data or cloud credentials. Use separate fake source/test recipient for CI and live demo fallback.

- FE-01 domain utility: strict/noImplicitAny, ESLint no-explicit-any, exported interfaces/generics/utilities and Zod boundaries. Unit tests exercised via API/worker. Document how it is consumed.
- FE-02 React SPA: at least four real routes (dashboard, monitors, alerts, settings), shared global UI state separate from Query server cache; three documented reusable components (RetailerCard, AlertCard, RuleForm), typed props/states, story build/tests and tag. Preserve independent runnable proof, then Next migration. Router major as assessor requests.
- FE-03 testing: one real end-to-end user flow, mock source/sender not fake UI assertions; no live retailer in CI. Vitest, Testing Library, Supertest, Playwright. Meaningful coverage report, push workflow proof.
- FE-04 quality: stable before/after budgets and numbers, manual keyboard and screen reader test, all applicable WCAG A/AA criteria reviewed, automated axe does not prove conformance on its own. Lighthouse lab TBT is not field INP; report web-vitals measurements and limitations.
- FE-05 Next: actual SSR/data fetch, handler-backed validated form, deliberate server/cache boundaries, deployed AWS route screenshots. Demonstrate protected identity.
- BE-01 Node: independently deployed Express (not Next route handlers alone), Prisma DB persistence, reject expired/tampered/wrong-group tokens and cross-user writes, integration tests and CI deploy.
- AWS-01/02 first deployment + multi-tier: capture real workload endpoint, CLI deployment logs, map of tiers/subnets, deny public DB/API reachability and prove private access; verify compute/caching/database boundaries.
- AWS-03 reference: submit versioned AWS architecture and Well-Architected review; proposal vs deployed distinctions, DR test. No claim actual enterprise landing zone without implementing.
- AWS-04 CI/CD: show plan on PR, actual merged apply, tests, digest promotion, private runner and audited rollback.
- DO-01 K8s: demonstrate app in actual cluster (EKS plus kind); show containers, Services, Helm, resource health, scaling and rollout; failure recovery. 
- DO-02 IaC: 2+ reusable modules in both environments, state locking test, least-privilege IAM, private RDS security proof, automated plan/apply and Checkov zero high report; actual dev/staging; preserve independent state/record proof and approve cost/time overlap. 

Begin evidence capture and ADRs at phase 0. Keep architecture diagrams and dependency decisions current. The final Slide Deck comes last and can present what was actually completed rather than assuming planned items passed. Confirm all 12 with reviewer (including interpretation of Terraform-only releases, S3 native locking, local vs cloud evidence and staged dev/staging window).

## 19 | Engineering reference links

Official documentation used to confirm relevant current behaviors: Cognito code/PKCE and JWT verification, Prisma database adapter/migrations, EKS private endpoint/networking and control-plane pricing, Valkey noeviction, CodeBuild VPC execution, Terraform S3 locking. Verify compatible exact versions, account quotas and region prices at implementation. All retailer access remains unverified and requires approval.

- Next.js: https://nextjs.org/docs/app/getting-started/installation
- Next Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- React Router: https://reactrouter.com/start/declarative/installation
- Zustand: https://zustand.docs.pmnd.rs/learn/getting-started/introduction
- Storybook: https://storybook.js.org/docs/get-started/frameworks/react-vite
- Express: https://expressjs.com/
- Prisma: https://www.prisma.io/docs/orm
- Prisma migrate deploy: https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate
- Cognito JWT verification: https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-verifying-a-jwt.html
- Cognito PKCE: https://docs.aws.amazon.com/cognito/latest/developerguide/using-pkce-in-authorization-code.html
- BullMQ schedulers: https://docs.bullmq.io/guide/job-schedulers/
- BullMQ production: https://docs.bullmq.io/guide/going-to-production
- Playwright browsers: https://playwright.dev/docs/browsers
- Playwright accessibility: https://playwright.dev/docs/accessibility-testing
- Lighthouse CI: https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md
- Core Web Vitals: https://web.dev/articles/vitals
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- AWS EKS: https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html
- AWS EKS pricing: https://aws.amazon.com/eks/pricing/
- EKS private endpoint: https://docs.aws.amazon.com/eks/latest/userguide/cluster-endpoint.html
- EKS network security: https://docs.aws.amazon.com/eks/latest/best-practices/network-security.html
- CodeBuild VPC access: https://docs.aws.amazon.com/codebuild/latest/userguide/enabling-vpc-access-in-projects.html
- ElastiCache parameters: https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/ParameterGroups.Engine.html
- AWS Well-Architected: https://aws.amazon.com/architecture/well-architected/
- AWS Pricing Calculator: https://calculator.aws/
- Terraform S3 backend and native locking: https://developer.hashicorp.com/terraform/language/backend/s3
- Terraform modules: https://developer.hashicorp.com/terraform/language/modules
- GitHub Actions OIDC + AWS: https://docs.github.com/en/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services
- Kubernetes tutorials: https://kubernetes.io/docs/tutorials/
- Helm: https://helm.sh/docs/
- Checkov: https://www.checkov.io/
- Resend idempotency: https://resend.com/changelog/batch-idempotency-keys

## 20 | Slide Deck (final project milestone)

**Milestone name: Slide Deck.** Last phase after implementation, deployment, actual validation and capstone evidence review. Create a comprehensive editable PowerPoint (.pptx), optional PDF export and a demo runbook/fallback recording. Reserve 8-14 focused hours; re-estimate based on actual evidence. This roadmap does not create a deck pretending unfinished work is done.

### Presentation brief (approximately 20-30 core slides + evidence appendix)
- Problem, user journey, initial requirements and what counts as a drop vs restock; source permissions and limits. Show actual running demo baseline/new event/alert/feed and status; use sanitized fixture demo if live source unavailable.
- Build progression: strict domain library, React Router SPA, shared components + Storybook, Next SSR and BFF, independent Express API / JWT roles, Prisma RDS, worker queue/outbox, delivery, deployment.
- Architecture and dataflow with tier diagram, API/auth sequence, DB relationship diagram, idempotency/retry lifecycle, Kubernetes topology and AWS VPC/SG/network restrictions, IAM/identity and Terraform modules/state.
- Why we selected each technology, alternatives considered and tradeoffs: React vs Vue/Angular; Vite SPA vs Next; Zustand vs Redux/Context; TanStack Query vs custom cache; Storybook vs custom docs; Express vs Next-only vs NestJS; Prisma/Postgres vs Mongo/Mongoose or previous Supabase; Cognito vs external auth; BullMQ/Valkey vs SQL-only queue; HTTP/Cheerio vs browser; Resend vs SES; EKS vs ECS/Fargate vs PaaS; Terraform vs CDK/CloudFormation; native S3 lock vs DynamoDB legacy; private CodeBuild vs public runner endpoint. Update actual ADRs; no universal superiority claims.
- CI/CD flow: push/PR testing, IAM OIDC, trusted Terraform plans, review/merge/apply, immutable images, private migration and rollback; zero high Checkov findings if achieved. Show AWS first workload, multi-tier proof, reference architecture/Well-Architected pillars, DB reachability, staging separation and actual cost/resource usage.
- Measured before/after quality, unit/component/integration/E2E reports; observed LCP/INP/CLS (sample/limitations), keyboard/screen reader and axe; uptime/scan health/latency, budget vs actual; recovery drill and remaining risks.
- Explicit 12-capstone coverage overview and one or more evidence slides per capstone listing rubric, implementation, proof link/tag/test result, verified/accepted status and limitations. Combine slides only if each criterion remains readable. No certification credit. Include out-of-scope tracks and approved deviations.
- Conclusion: lessons, operational limitations, security risks, cost tradeoffs, future retailers, improvement roadmap; appendix signed-off rubric, references, ADR index, diagrams and demo instructions.

### Deck completion gate
- [ ] Freeze actual status and matrix; obtain reviewer feedback; verify feature proof and trace each criterion to real code/test/deployment/report.
- [ ] Build editable slides (visual storytelling, diagrams, evidence, tradeoff comparisons and concise claims), use no secrets/PII or unauthorized source visuals. Include citations/commit IDs and dates.
- [ ] Export PPTX, optionally PDF; render every slide and fix legibility, overlaps/clips; verify deck opens and links correct. Rehearse and time; run offline fallback demo.
- [ ] Present final review-ready project and capstone outcomes, not planned work described as completed. Record accepted/partial/out-of-scope status of each.

