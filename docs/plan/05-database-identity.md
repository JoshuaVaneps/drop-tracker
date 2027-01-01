> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 05 | Database, Prisma and identity

### Data model (Prisma maps explicit SQL constraints)
Use UUID PKs, source IDs as text, UTC timestamptz, integer minor currency units. Cognito subject is an immutable per-pool identity, not a Supabase auth.users FK. Store pool identifier/environment too if an issuer can vary. Prisma schema + committed migrations are the only schema authority, including explicit SQL RLS grants, partial indexes and constraints that Prisma cannot represent directly.

| Table | Key fields / constraints |
| --- | --- |
| profiles | id PK, cognito_sub UNIQUE, verified_email (only after verified), timezone, created_at |
| retailers | id, slug UNIQUE, name, domain, enabled; operator allowlist |
| sources | id, retailer_id, approved_url, region, category, mode, min_interval_seconds, policy_checked_at, active, parser_version |
| monitors | id, source_id UNIQUE, enabled, interval, next_due_at, lease_token, lease_until, initialized_at, last_success_at, health |
| watch_rules | id, user_id, monitor_id, enabled, event_types, category/size/color filters, channel_id, timestamps; channel belongs to user |
| products | id, retailer_id, region, external_product_id, canonical_url, name, category, first/last_seen; UNIQUE(retailer_id,region,external_product_id) |
| colorways | id, product_id, external_color_id, label, image_url, first/last_seen; UNIQUE(product_id,external_color_id) |
| variants | id, colorway_id, external_variant_id, size, availability, price_minor, currency, availability_revision, last_observed_at, last_confirmed_at; UNIQUE(colorway_id,external_variant_id) |
| scan_runs | id, monitor_id, slot_key, started_at, finished_at, status, count/errors, parser_version, source_hash; UNIQUE(monitor_id,slot_key) |
| monitor_seen | monitor_id, subject_type, subject_id, first/last_seen; UNIQUE(monitor_id,subject_type,subject_id) |
| events | id, monitor_id, retailer_id, type, product/colorway/variant IDs, occurred_at, dedupe_key UNIQUE, payload jsonb |
| notification_channels | id, user_id, type, verified recipient, enabled, timestamps; owner-scoped |
| notification_deliveries | id, user_id, event_id, channel_id, state, attempts, next_attempt_at, provider_id, last_error, lease; UNIQUE(event_id,user_id,channel_id) |
| notification_attempts | id, delivery_id, attempt_no, outcome/sanitized_error, timestamps; UNIQUE(delivery_id,attempt_no) |
| test_delivery_requests | id, user_id, channel_id, state, expiry, rate-limit audit, lease, provider_id |
| manual_scan_requests | id, operator_id, monitor_id, status, requested_at, audit result |
| worker_heartbeats | instance_id PK, role, last_seen_at, version, status |

One global monitor per approved source aggregates many user watch rules; no extra retailer traffic per user. For size alerts, require real variant ID and state; use deterministic source-specific identity and only synthetic default colorway if truly no distinction. Composite FKs/transaction checks enforce channel ownership.

### Prisma migration and query checklist
- [ ] Schema enums, FK relations, unique constraints and timestamp rules; index enabled next_due_at, watcher monitor/user, event cursor (occurred_at,id), deliveries status/next_attempt_at, scan-run history and FK paths. Use migrations with reviewed SQL for RLS and database-specific partial indexes.
- [ ] Local prisma migrate dev, prisma generate, fixture seed. CI build/test against clean Postgres applies committed migrations with dedicated migration role, including SQL RLS and constraints; checks schema drift separately. AWS migration pipeline uses prisma migrate deploy once per environment via authorized private migration job, never migrate dev or db push. Use backwards compatible expand/contract migrations, backups, dedicated migration credentials and rollback plan.
- [ ] Shared generated client via @prisma/client + version-appropriate @prisma/adapter-pg; separate API and worker instances per process and restricted DB roles. Set conservative pools, connect TLS with AWS RDS CA verification, close on shutdown. Manage credentials via Secrets Manager. Prisma is ORM authority; use parameterized $queryRaw / $executeRaw only for row locks, due work, transactional RLS context and special SQL; never unsafe interpolated SQL.
- [ ] Persist observations, event insertion and outbox in one DB transaction; use locks/fencing and unique constraints; do not hold transaction open during retailer request. Test duplicate scans, out-of-order events, races and foreign-key ownership.
- [ ] RLS on user-owned tables, no default access. For API transactions, set transaction-local verified actor ID (e.g., set_config app.user_id true) and role from validated JWT-derived application context; all repository queries in same transaction. Roles not owners / BYPASSRLS; test grants and cross-user isolation. Restrict worker privileges to required tables and use deliberate worker policy; migration/admin DDL identities never in API/web/worker. No browser/public network DB access.

### Identity and session model
Cognito user pool: invite/admin-created users, block self-signup, enforce MFA for operator where supported, dedicated dev/staging pools and clients, callback/logout allowlist and minimal scopes. Use managed sign-in OAuth authorization code with PKCE, state, nonce. Next server exchanges code with openid-client; use pinned compatible protocol client, validate issuer/client ID/nonce, one-time flow and exact callback; no implicit grant or tokens in URLs.

Next creates cryptographically random opaque session ID stored in Secure HttpOnly SameSite=Lax cookie (short idle/absolute TTL). Store token set encrypted at rest in private Redis session namespace using distinct ACL user/key prefix from BullMQ; rotate key, encrypt token data with authenticated encryption, lock refresh, revoke/delete session on logout; handle Redis loss by sign-in again. No token in browser localStorage/client session DTO, no DB access from Next. Use TLS and CSRF Origin/token validation for mutations; rotate session on auth, verify callback and prevent open redirect. If session isolation/security cannot be validated, use separate cache; never mix unrestricted credentials.

Express verifies Cognito access JWT via aws-jwt-verify: signature/JWKS, correct pool/issuer, client_id or expected audience as appropriate, token_use access, expiry, relevant scopes, user subject, groups allowed by route. Reject ID tokens as API bearer tokens. Role groups USER and OPERATOR (operator controls approved sources). Verify email attributes through authorized Cognito GetUser with appropriate scope, matching subject; never trust email supplied by browser. Synchronize profile only after verified identity; test missing/unverified attributes. Group changes take effect on token refresh, mitigate stale elevated access with short token lifetime and server-side operator revocation check for destructive operations.

| Actor | Allowed operations |
| --- | --- |
| Anonymous | Login/callback and minimal health |
| USER | Own preferences/channels/deliveries; events for authorized subscribed sources; never edit system catalog |
| OPERATOR | Approved source configuration/pause/manual eligible scan, operational status; auditable, no arbitrary destinations |
| Worker DB user | Catalog/runs/events/outbox, rule read for matching; no identity admin |
| Migration role | Versioned DDL, no ordinary web runtime use |

Local test auth uses test fixtures/public keys with real signature/expiry tests and explicit env guards. AWS dev/staging integration must validate actual Cognito flow and groups; fixture issuer never enabled cloud. CI verifies 401/403 and two-user isolation across API, SQL grants/RLS. Retain scan metadata 30 days, event/delivery history 180 days initially; document deletion, raw fixture handling and backup limits.
