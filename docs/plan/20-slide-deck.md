> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
