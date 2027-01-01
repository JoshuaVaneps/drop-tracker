> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
