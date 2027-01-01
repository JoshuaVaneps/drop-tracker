> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
