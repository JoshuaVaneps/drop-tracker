> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
