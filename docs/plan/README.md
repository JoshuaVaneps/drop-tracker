# The plan, by section

The original 49-page plan is in [original/](original/), unchanged. It is split here so a session reads only what its brief names.
**[CHANGES.md](CHANGES.md) wins wherever it disagrees with a section.** Read it once before relying on sections 3, 4, 13, 15 or 16.

**The scope changed on 1 January 2027:** Fabletics and Aniqi, by email first. Changes 20 to 27 say what that alters in sections 0, 1,
4 to 11 and 16. Ideas left for later are in [FUTURE.md](FUTURE.md).

| Section | File | Covers |
| --- | --- | --- |
| 0 | [Overview and stack](00-overview.md) | Final stack, scope, effort |
| 1 | [Product scope and acceptance criteria](01-scope.md) | Goal and user journey; MVP and portfolio boundary; Product semantics; Release gate |
| 2 | [Architecture and responsibilities](02-architecture.md) | Production-like AWS topology; Responsibility matrix; Why these architectural choices |
| 3 | [Repository and development setup](03-repository.md) | Workspace tree; Foundation checklist; Bootstrap commands; Workspace script contract |
| 4 | [Dependency and service inventory](04-dependencies.md) | Frontend and shared packages; Backend, database, worker; Tooling, tests and CI; Example installation by workspace; Hosted services and prerequisites |
| 5 | [Database, Prisma and identity](05-database-identity.md) | Data model; Prisma migration and query checklist; Identity and session model |
| 6 | [Backend / Express and Next server seam](06-backend-next.md) | Independent Express service; HTTP contracts; Shared contract; Next.js BFF |
| 7 | [Monitoring / retailer integrations](07-monitoring.md) | Stage 0: retailer discovery; Candidate source backlog; Adapter interface and normalization; Fetch pipeline; Event/diff rules and idempotency |
| 8 | [Server-side worker and scheduling](08-worker.md) | Processes and queues; Worker flow; Operational settings; Worker engineering checklist |
| 9 | [Alerting and notification delivery](09-notifications.md) | MVP channel design; Delivery lifecycle and exactness; Additional channels, later |
| 10 | [Frontend / UI engineering](10-frontend.md) | UI routes and modules; Dashboard wireframe; Design and implementation tasks; React capstone requirements integrated into UI tasks; Frontend completion gate |
| 11 | [Security, compliance and reliability](11-security.md) | Threat model and mitigation checklist; Privacy and source policy; Non-functional targets |
| 12 | [QA and testing strategy](12-testing.md) | Test pyramid; Required scenario matrix; Quality capstone gates; Testing workflow |
| 13 | [Cloud architecture and AWS infrastructure](13-aws.md) | AWS ladder progression; Infrastructure design: dev and staging are independent; AWS service inventory and design tasks; Multi-tier communication matrix; Reference architecture deliverable |
| 14 | [Kubernetes and container engineering](14-kubernetes.md) | Container build; Helm and Kubernetes resource inventory; Local and AWS Kubernetes tasks |
| 15 | [Terraform, governance and CI/CD](15-terraform-cicd.md) | Reusable modules and state; Bootstrap + remote state; GitHub Actions and two-layer private execution; Governance, policies and capstone evidence; Environment variables |
| 16 | [Implementation backlog, budget and effort](16-backlog.md) | Discipline-by-discipline milestone table; Sequential milestone checklist; AWS cost planning and guardrails |
| 17 | [Operations and expansion](17-operations.md) | Operational runbook and monitoring; Add another retailer |
| 18 | [Capstone acceptance matrix and evidence](18-capstones.md) | Evidence register and criteria |
| 19 | [Engineering reference links](19-references.md) |  |
| 20 | [Slide Deck (final project milestone)](20-slide-deck.md) | Presentation brief; Deck completion gate |
