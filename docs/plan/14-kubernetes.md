> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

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
