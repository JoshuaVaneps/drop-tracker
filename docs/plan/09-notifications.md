> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 09 | Alerting and notification delivery

### MVP channel design
Email arrives even if you are not on the dashboard. Use Resend transactional messages from a verified sender domain; initially send only to Joshua's verified address (obtained from the signed-in account or explicitly verified). No mass mailing, unverified arbitrary recipients or retailer credentials. Each event remains in the in-app feed regardless of channel failure. Alert copy is factual: retailer, type, product/color/size if known, detection time in America/New_York, observed price if known, product link, preferences link. Do not claim availability is guaranteed when the user clicks.

**Example email** (illustrative data, not an actual drop)
```text
Subject: Fabletics - new men's product detected
New product: Example Training Tee
Detected: 10:31 AM ET | US catalog
Observed price: $39.95 (if available from source)
View product: [approved canonical product URL]
Manage alerts: [your app /settings/notifications]
Prices and stock may change after detection.
```

### Delivery lifecycle and exactness
`PENDING -> SENDING -> SENT` (provider accepted); optionally `DELIVERED` from validated provider webhook. Other terminal status: `SUPPRESSED`, `FAILED`, `UNKNOWN_SEND`. Retryable failures move to `PENDING` with backoff and `next_attempt_at`. Distinguish “accepted by email provider” from “delivered to inbox.” Avoid promising exactly-once network delivery; implement at-least-once processing with idempotent persistent intent and provider controls.

- [ ] Implement `NotificationProvider.send(delivery): Promise<ProviderResult>`; pass only validated DTOs. Email provider uses Resend. Add a dev/test provider that records in memory or local logs without sending real mail.
- [ ] Durable unique delivery `(event_id,user_id,channel_id)` ensures overlapping user rules do not send multiple copies. Separate test delivery IDs; rate-limit test messages and user-triggered actions (e.g., 3 per hour initially).
- [ ] Set provider idempotency key derived from immutable delivery UUID, identical across retries. Store first-send time, provider ID, payload hash and provider window; retry ambiguous timeouts only while provider's deduplication contract still applies. Do not auto-resend an ambiguous send after that window; mark `UNKNOWN_SEND` and offer operator review with audit. Verify provider documentation before enabling.
- [ ] Retry transient network/429/5xx within provider rate limits; permanent invalid recipient/domain errors go to failed/suppressed. Backoff with jitter and maximum attempts (initial 5); no continuous retry loops. Pause channel on repeated hard bounces or rejected addresses.
- [ ] Suppress disabled channels and unsubscribed rules before sending. Allow one-click rule disable in app, authenticated preferences, global pause, and optional notification quiet hours/digest later; instant alerts default to no quiet-hour restriction only if user chooses that behavior.
- [ ] If adding delivery webhooks, implement verified signature and replay protection using provider's documented raw-body verification; unique provider event ID, monotonic state transitions and restricted endpoint. Do not trust arbitrary inbound status. This webhook is optional for first MVP.

### Additional channels, later
- **Discord:** user-authorized webhook URL stored encrypted/server-only, validated against provider host and format; rate-limit sends and handle provider idempotency limitations. Rotate/delete compromised webhook; no unverified webhook destination.
- **Web push:** register service worker and permission workflow, generate VAPID keypair, store per-device subscriptions securely, handle expiry/revocation. iOS browser/device constraints must be verified; installable PWA may be needed depending on platform.
- **SMS:** only after cost, opt-in, opt-out and applicable messaging requirements are understood; no unsolicited marketing. Start with email rather than buying SMS infrastructure.
