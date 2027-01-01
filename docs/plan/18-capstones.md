> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
