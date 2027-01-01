> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
