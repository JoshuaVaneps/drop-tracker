> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
