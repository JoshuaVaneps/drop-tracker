> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 12 | QA and testing strategy

### Test pyramid
| Test layer | Tools / what to validate |
| --- | --- |
| Unit | Vitest: normalization, price conversion, IDs, filter matching, event rules, time/backoff, Zod schemas |
| Adapter contract | Vitest with sanitized stored fixtures: known data, variants, pagination, changes, parser failures, rate-limit parsing |
| DB integration | Local Compose + real Postgres/Prisma: migrations, constraints, RLS, row locks, concurrent diff/outbox, cross-user auth |
| Queue integration | Local real Redis/BullMQ: recurring dispatch, lease expiry, retry, failure, enqueue-commit gap, worker restart |
| API integration | Supertest with Express + Next running, local DB/test issuer: CRUD, unauthorized, invalid payload, filtering, cursor and rate limit |
| Component | Testing Library + jsdom: rule form, status badges, empty/errors, accessibility interactions |
| E2E | Playwright test Chromium: login, baseline, fake new drop, delivery capture, visible event, rule disable |
| Production smoke | Approved retailer read-only controlled scan, test email, status heartbeat, staging/prod deploy and rollback |

### Required scenario matrix
- [ ] Baseline contains 20 known products -> no alerts; same complete scan twice -> zero changes.
- [ ] Add one new product -> one product event and exactly one matching delivery row; same scan/job retried -> no duplicate.
- [ ] Existing product + new color -> one colorway event; new product with multiple initial colors -> one product event, not multiple color events.
- [ ] Confirmed size L OOS -> in stock -> one restock alert for matching L rule. Unknown -> in stock, product absent, stale OOS, unsupported size -> no false restock.
- [ ] Two overlapping rules for one recipient -> one delivery/channel; another user with matching subscription -> own delivery only.
- [ ] Concurrent scan, job duplicated, lease lost, scan completes out of order -> only current valid lease commits; no duplicate events.
- [ ] 429/Retry-After, 403, timeout, malformed page, locale changed, challenge page and suspicious empty catalog -> no false event, safe backoff/pause and visible health.
- [ ] Restart after persist-and-before-enqueue; Redis queue loss -> due/outbox reconciler reconstructs pending work without new duplicate event rows.
- [ ] Provider 429/5xx -> retry; permanent failure -> failed status; ambiguous timeout -> same idempotency key within verified window; expired ambiguity -> human review.
- [ ] User A cannot read/edit user B's rules, channels, deliveries or unauthorized source via HTTP or direct application DB role. Test invalid channel ownership and direct DB grants/RLS.
- [ ] Disable rule/channel/source while queued -> no delivery or source fetch after recheck; already dispatched network sends may not be retractable (document).
- [ ] Staging fixture run verifies real Cognito JWT/RBAC, private Express API and RDS through authorized private CI; no external retailer traffic; real alerts restricted to test recipient; actual source monitoring disabled in CI.

### Quality capstone gates
- [ ] Record a before/after baseline on a consistent staging build, fixed device/network profile, synthetic fixtures, at least 3 runs per representative route (dashboard, monitors, preferences); record method and median. Compare LCP/CLS, TBT as lab responsiveness proxy, JS budget and interaction traces. Set a Lighthouse CI budget before improving code (initial LCP <= 2.5s, CLS <= 0.1, TBT <= 200ms, performance score >= 90; tune with recorded rationale). Document thresholds as project targets.
- [ ] Instrument web-vitals LCP/INP/CLS; aim for good LCP <= 2.5s, INP <= 200ms, CLS <= 0.1. Lighthouse navigation does not measure real field INP. Exercise representative interactions, capture measured INP with web-vitals and appropriate testing; label local/synthetic/private-user data, sample size and limitations. Do not claim field p75 conformance without sufficient representative field data.
- [ ] Run axe-core via @axe-core/playwright on key routes and error/dialog/form states; explicitly configure supported WCAG 2.2 A/AA and earlier applicable rule tags. Fix findings and archive reproducible report. Automated checks alone do NOT establish WCAG 2.2 AA.
- [ ] Record manual keyboard-only, zoom/reflow, focus/error behavior, contrast and screen-reader checks (VoiceOver + Safari or NVDA + Firefox/Chrome). Review all applicable WCAG 2.2 A/AA criteria and document remaining gaps/limitations before claiming conformance.
- [ ] Save `docs/quality/before-after.md`, Lighthouse runs, web-vitals sample, axe report, manual checklist and screenshots; include rationale for improvements and remaining issues. CI on every push runs unit, component, E2E, accessible page scans and repeatable lab checks (staging/fixture mode; do not contact retailers).

### Testing workflow
Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, local integration, SPA/web/API/worker builds, Storybook build, browser E2E, axe and Lighthouse checks before merging. Set CI to run on every push (and pull request). Target high coverage of event detection, idempotency and authorization code; require all scenario cases rather than relying purely on percentage. In CI start isolated DB/Redis, apply migrations, seed synthetic retailer data and use mock Resend/sender. Never use live retailer pages as repeatable CI fixtures. Run controlled staging monitor with permission only after test suite passes. Match browser binary/package versions in CI.
