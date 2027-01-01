> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 06 | Backend / Express and Next server seam

### Independent Express service (NodeJS capstone)
Request flow: router -> JWT middleware -> RBAC/ownership + validated params/body -> controller -> domain service -> Prisma repository -> typed serializer. Scope requests by the verified actor, not supplied user_id. Use dependency injection for repositories/notifications, no global arbitrary credentials, error boundary, structured request IDs, Helmet, bounded body and request timeouts, rate-limit by actor and route; shared limiter in Redis if horizontally scaled using reviewed compatible store or implement deliberate atomic Redis counter/TTL. Do not expose raw errors or trust arbitrary proxy headers. API ClusterIP is internal, not public ALB ingress; no wide CORS; optional local SPA fixture mode.

### HTTP contracts (REST /api/v1)
| Method + path | Contract |
| --- | --- |
| GET /retailers | Approved active sources and capabilities |
| GET /monitors | User-relevant source, health/freshness, effective interval |
| GET/POST /rules | Own rule list/create; 201 for create |
| PATCH/DELETE /rules/:id | Update or remove owned rule; validate same-user verified channel; 404 scoped miss |
| GET /events | Cursor paginated feed, retailer/type/date only where authorized |
| GET /events/:id | Product/event metadata and observed stock when supported |
| GET /channels | Own verified notification destinations |
| POST /channels/:id/test | Rate-limited durable test intent; 202, independent mock/live pipeline |
| GET /deliveries | Own history, status, cursor paging |
| POST /admin/monitors/:id/scan | Operator only; durable next-eligible request, 202; never scrape within API |
| POST /admin/monitors/:id/pause | Operator only; pause, audit, reject queued work |
| GET /healthz and /readyz | Lightweight health + readiness; probes not public detailed diagnostics |
| GET /openapi.json (private) | Versioned OpenAPI from shared Zod models; reviewed scopes/statuses/errors |

### Shared contract
```ts
export type EventType = 'NEW_PRODUCT' | 'NEW_COLORWAY' | 'RESTOCK';
export type Availability = 'IN_STOCK' | 'OUT_OF_STOCK' | 'UNKNOWN';
export interface WatchRuleInput {
  monitorId: string;
  enabled: boolean;
  eventTypes: EventType[];
  categories: string[];
  sizes: string[];
  colors: string[];
  channelId: string;
}
export interface EventDto {
  id: string; eventType: EventType;
  retailer: string; productName: string;
  productUrl: string; imageUrl?: string;
  detectedAt: string; color?: string; size?: string;
  availability?: Availability;
  priceMinor?: number; currency?: string;
}
```
Rule validation: empty filters mean all supported values, unsupported capabilities disabled. Never treat unknown as a size match for restocks. Apply size restrictions to new products only when matching availability is known; document status in UI. Reject arbitrary retailer URLs, UUID/enum/array overflows and foreign ownership.

### Next.js BFF (meta-framework capstone)
- [ ] Server-rendered dashboard and monitor detail pages use a server-only private Express client. Forward verified access token from server-side session; Express remains authorization authority. Explicit cache/no-store for personalized live data; use suitable caching only for non-sensitive static assets/public config and document tradeoff.
- [ ] Route handler backs real watch form POST/PATCH (origin/CSRF, session, Zod validation, call Express, map response); server action optional. Other same-origin thin handlers forward allowed contracts to fixed internal URL, never user-supplied proxy targets. Refresh tokens only server side; no leak to browser or logs.
- [ ] Frontend uses TanStack Query for interactive server-state updates; Next SSR for initial pages. Reuse types and components from tagged React SPA. Test UI route mutation across actual Next -> Express -> Prisma -> Postgres in staging/fixture.
- [ ] Document request/response examples, 400, 401, 403, 404, 409, 429, 500 and safe correlation IDs; private no-store for user responses. Cursor (occurred_at,id), max page size 50. Supertest covers REST auth roles, validation, persistence and concurrency with test DB; verify real Cognito/AWS deployment separately.
- [ ] Publish OpenAPI schema and CI/deployment evidence for NodeJS capstone. Do not count a Next-only API as Express credit.
