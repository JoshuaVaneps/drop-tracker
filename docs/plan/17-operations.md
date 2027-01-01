> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 17 | Operations and expansion

### Operational runbook and monitoring
| Signal | Initial trigger | Action |
| --- | --- | --- |
| Worker heartbeat | 3 min stale | External alarm, check EKS pod readiness and logs; reconcile SQL due records |
| Source freshness | >2 effective intervals without valid scan | Inspect eligibility, queue, policy/parse failures; pause safely |
| Queue/DB | Backlog, Redis OOM/connection, DB pool exhaustion | Inspect CloudWatch metrics and RDS/Valkey, scale within budget; recover from durable due/outbox |
| Parse anomalies | Repeat invalid/sudden item count drop | Pause source; review approved fixture and parser, do not issue false events |
| Email | Provider rejects, ambiguous send, bounce | Pause affected destination; inspect dedupe window before retry |
| API/UI | Elevated 401/403, 5xx, latency | Diagnose auth/config/deploy; revert digest through approved IaC pipeline |
| AWS budget | Actual or forecast threshold | Inspect inventory, pause optional resource use and execute approved teardown |
| Backup | Scheduled restore exercise fails | Fix backup configuration, log actual RPO/RTO and re-test |
| Terraform drift | Unexpected plan | Investigate audit logs, remediate via reviewed code; no console hotfix |

Create CloudWatch log groups with bounded retention, structured IDs/run/event/delivery correlation, redaction, health dashboard, app metrics, external dead-man heartbeat. Monitor resource limits and queue lag, set budget and alarms. Test worker shutdown and pod restart. Control-plane support upgrade before extended price; update patch versions via reviewed plan. Document on-call, pause sources/sender, key rotation and incident response. Keep system alerts separate from product alerts. Recovery target RTO <= 4h for initial private service remains a target, not SLA; document measured recovery and actual RPO under chosen paid backup policy.

### Add another retailer
1. Approve source and conservative allowed cadence; determine locale/IDs/availability and public feed vs authorized page; do not assume same markup, member price or stock.
2. Adapter registry entry/fixtures, normalize and contract tests. Validate malformed/truncated/challenge responses and 429 cooldown; manual approved dry-run.
3. Create monitor and subscription, baseline without historic alerts, observe limited canary and delivery capture. Monitor costs/capability; enable email only on approval.
4. Add category filters, announcement feeds, watchlist, digest/web push/Discord if justified; ensure all source and privacy/notification policy protections. Scale worker independently before adding browser pool; cap traffic, use shared global origin limits.
