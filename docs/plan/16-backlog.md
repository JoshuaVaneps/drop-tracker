> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
