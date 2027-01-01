> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 08 | Server-side worker and scheduling

### Processes and queues
Run one always-on Node worker service initially in its own EKS Deployment: scheduler registration, due dispatcher, scan worker, email delivery worker and health endpoint. Use the shared Prisma client with worker-only PostgreSQL role; explicit interactive transactions and parameterized SQL for row locks, due slots, fenced leases and outbox. API and worker are independent deployables. Split into deployments later if browser memory or queue backlog demands it. Redis/Valkey must support BullMQ locking and scheduling primitives; local AOF where appropriate, managed ElastiCache compatible cluster mode disabled, `noeviction`, TLS/auth and backup/replica options as budget permits. PostgreSQL is durable truth; verify queue-loss recovery rather than assume managed AOF. Use private networking and dedicated queue ACL/namespace, not a generic HTTP cache.

| Queue | Trigger | Payload |
| --- | --- | --- |
| `dispatch` | BullMQ Job Scheduler, e.g. every minute | no user data; find due monitors/outbox |
| `scan` | Dispatcher; bounded by approved source cadence | monitorId, slotKey, leaseToken |
| `deliver` | Dispatcher sees pending outbox | deliveryId only |
| `maintenance` | Daily scheduled job | retention / stale lease reconciliation |

### Worker flow (build and test in this order)
1. Boot validates worker env, tests DB/Redis, initializes adapter registry and queues; upsert stable scheduler IDs (`upsertJobScheduler` in compatible BullMQ versions) for dispatcher and daily maintenance. A scheduler job can be delayed by backlog; monitor lateness rather than claiming exact real-time scanning.
2. Dispatch selects due, enabled monitors via `FOR UPDATE SKIP LOCKED`, checks source policy and applied minimum interval, claims with a unique lease token and expiry, sets `next_due_at` consistently, and enqueues scan jobs with a deterministic queue-safe hashed ID. If enqueue fails or process dies between DB commit and enqueue, leave recovery metadata and let expiry/reconciliation requeue the same `slot_key`. Reconcile expired leases first; prevent starving due sources.
3. Scan worker validates lease ownership, enabled flags, due slot and source policy. Acquire a global per-origin limiter/lock across jobs (one concurrent request group per origin initially); recheck rate limits before each page/attempt. Use a shared cooldown record on 429/Retry-After. If no slot, reschedule safely. Use abort timeout and lease renewal.
4. Run adapter, persist run outcome, normalized catalog, membership and events inside a DB transaction. Apply rows in deterministic order; reject older observation timestamps; verify active lease token within transaction to prevent stale worker commits. For successful complete scan, initialize baseline or diff with locked previous state. Do not hold transaction open while fetching.
5. On event insert, evaluate currently enabled watch rules once using normalized attributes and supported capabilities, construct one outbox delivery per recipient/channel (unique keys) in the same transaction. A rule edited after event does not resend history. Before send, recheck channel enabled/verified and user eligibility; suppress if unsubscribed or no longer matches.
6. Release lease after result is durably persisted; update health and next due time from completion/cadence policy. Retries use the same logical slot, not a new baseline. On final failure record error and next eligible due time; do not erase last good scan timestamp.
7. Dispatcher claims due notification deliveries and enqueues one job per delivery. Delivery worker atomically claims outbox row, persists attempt state, sends, records provider ID/status or schedules retry. Database reconciliation repairs queue-lost pending or expired leases. Keep delivery keys stable across retries; see alerting discipline.

### Operational settings (initial targets, subject to policy)
| Setting | Default | Reason |
| --- | --- | --- |
| Effective scan interval | 30 minutes or source-approved minimum, whichever is longer | Start modestly; lower only if authorized |
| Dispatcher tick | 60 seconds | Low overhead reconciliation |
| Max scan concurrency | 2 global HTTP, 1 per origin | Bound network and DB load |
| Browser concurrency | 1 | Bound memory/CPU |
| Scan timeout | 20s HTTP / 60s browser total | No stuck work |
| Lease | 3 minutes, heartbeat renew before expiry | Recover crashed worker; fence stale write |
| Retry | Up to 3 eligible attempts, exponential 1/5/15m + jitter but never violate approved minimum/Retry-After | Avoid repeated failures and bursts |
| Failed source | Repeated errors: exponential source cooldown, operator notice; disable on disallowed/challenge | Prevent persistent unwanted probing |

With four independent sources checked every 30 minutes, there are 192 nominal source checks per day (4 x 48), before extra pages or retries. At 15 minutes that doubles to 384. This is volume math, not permission; choose the slowest allowed cadence, cap actual requests and account for provider resource limits. Report freshness and last success, not an unqualified “live” status.

### Worker engineering checklist
- [ ] Redis connection config tailored for BullMQ worker vs producer; review current guidance on retry behavior. Configure safe job retention and bounded completed/failed job history.
- [ ] Dispatcher and scan handlers idempotent; unique DB run slot, event and delivery keys tested. Each retry obeys source minimum spacing; queued job aborts on source disable.
- [ ] Concurrency control, per-origin budget, leases, stale run recovery, outbox recovery and shutdown on SIGTERM/SIGINT. Stop acquiring new jobs, close workers/queues, browser and DB pool after in-flight time limit.
- [ ] Simple HTTP `/healthz` and `/readyz` for host; no secrets or detailed diagnostics exposed. Persist worker heartbeat; alert on stale heartbeat independent of worker.
- [ ] Structured event logs correlate `requestId`, `monitorId`, `runId`, `eventId`, `deliveryId`; no raw HTML/PII/tokens.
