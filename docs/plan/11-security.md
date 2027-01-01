> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 11 | Security, compliance and reliability

### Threat model and mitigation checklist
| Risk | Control |
| --- | --- |
| Unauthorized retailer automation | Approve each source and cadence, respect terms/robots and bans, no captcha bypass; pause if uncertain |
| SSRF and hostile links | Approved source allowlist; validate URL scheme/hostname/path, every redirect and resolved IP; reject private/link-local/metadata IPs; restrict server egress; avoid arbitrary user URLs |
| Malicious retailer content | Parse text only, validate MIME/size/schema, escape UI output, isolated browser without credentials, restrict downloads and network destinations |
| User data leakage | RLS + server authorization, own channel/rule IDs, private no-store, no exposed worker DB role or shared cookies |
| Duplicate alert / race | DB unique keys, transactional outbox, fenced leases, provider idempotency; repeat fixture and concurrency tests |
| False positive on parse failure | Baseline and completeness gate; unknown != OOS, no inference from missing rows, parser version + health alert |
| Rate limiting & traffic spikes | Per-origin limits, jitter, bounded pagination, backoff and Retry-After, controlled manual checks |
| Credential exposure | Secrets manager, least privilege, TLS, rotate keys, scrub logs; never commit `.env` or screenshots with tokens |
| Unbounded resource use | Timeouts, request/response size limits, queue limits, browser memory cap, scheduled retention and budget alerts |
| Lost jobs / failed deploy | Durable DB due/outbox state, reconciliation, backups/restore drills, health checks and rollback |

### Privacy and source policy
Only collect data needed for personal alerts; never store retailer login credentials or session cookies unless explicitly authorized and separately designed. Do not collect unnecessary customer/user data. Store immutable audit events without raw PII, and verify recipient before enabling delivery. Use provider opt-out/disable controls, access/deletion process and retention rules. Approved public product URLs may be linked; use product metadata and images only consistent with source permissions. No fake browser identity rotation, proxy rotation or automated purchasing. This plan intentionally does not assume any named retailer allows scraping or expose private API endpoints.

### Non-functional targets (engineering targets, not guarantees)
- 95% of successful scan cycles finish within their effective interval over a seven-day controlled test (excluding allowed backoff, explicitly tracked); alert if freshness exceeds 2 intervals.
- Dashboard should load recent feed in under 2 seconds under private-user normal conditions; measure staging p95 rather than claim a production SLA.
- Matching email enqueued within one minute of validated event and attempted promptly when worker healthy; total detection delay is bounded by allowed cadence, retries, queue backlog and source publication lag.
- A repeated identical observation does not generate additional event or delivery rows. Duplicate workers cannot commit a stale lease. Every delivery has auditable state.
- Recovery targets: DB backup/recovery point depends on chosen provider plan; document actual RPO/RTO from hosting tier and practice restore. Initial target RTO <= 4h, not contractual guarantee.
