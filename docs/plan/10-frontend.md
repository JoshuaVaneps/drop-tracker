> Part of the original plan, unchanged. Where [CHANGES.md](CHANGES.md) disagrees, CHANGES.md wins.

## 10 | Frontend / UI engineering

### UI routes and modules
Design a clean personal dashboard, mobile-first since alerts will often be opened on your phone. Build the Vite React SPA first, preserve a working tagged capstone with 4+ real React Router routes, then port shared components to the Next App Router. The SPA talks to a deterministic fixture API first; integrate the real authenticated server seam in Next. Do not maintain two production frontends or attach React Router to Next pages. Use Next layouts, Tailwind tokens and reusable components. Build with mocked data before integrating the actual API. Avoid overbuilding a component library; use native controls and accessible primitives where possible.

| Route | Components and responsibilities |
| --- | --- |
| `/login` | Auth form, error states, callback, logout; no open registration by default |
| `/dashboard` | Recent matched alerts, freshness, active monitor count, links to products |
| `/monitors` | Retailer cards, capability chips, source health, last successful scan, subscription status |
| `/monitors/[id]` | Source details, recent events, category availability and rule editor |
| `/alerts` | Filterable events, retailer, event type, sort/date, cursor-based pagination |
| `/alerts/[id]` | Product metadata, source link, detection time, availability confidence and matched type |
| `/settings/notifications` | Verified email channel, test alert, enabled toggle, delivery history |
| `/admin` (operator only) | Source status, pause, approved manual scan request, worker health; safe error details |

### Dashboard wireframe (illustrative)
```text
+------------------------------------------------------+
| Drop Tracker                 Monitors  Alerts  Gear  |
+------------------------------------------------------+
|  Active monitors: 1      Last successful scan: 10:31 |
|  New in 24h: 2           Worker: Healthy             |
+------------------------------------------------------+
| Fabletics (US / Men)       Active   Last check 10:31 |
| New products / colorways   30 min   Manage rule       |
| Nike                       Coming later               |
+------------------------------------------------------+
| Recent alerts               [Retailer] [Type] [Date]  |
| [img] New product        Example Tee     10:31 ET     |
| [img] Restock            Example Jogger  L   09:45   |
|                                        View product  |
+------------------------------------------------------+
```

### Design and implementation tasks
- [ ] Define Tailwind colors/typography, 8px spacing rhythm, light/dark support optional. Build `AppShell`, `Sidebar`, `MobileNav`, `StatCard`, `RetailerCard`, `StatusBadge`, `AlertCard`, `EventFilters`, `RuleForm`, `DeliveryStatus`, `EmptyState`, `ErrorState`, `Skeleton`.
- [ ] Design responsive layouts: desktop sidebar/top controls; mobile single-column list and accessible navigation. Make product link easy to tap; avoid autoplay or confusing duplicate links. Product images may use only permitted source images; use fallback placeholder if unavailable, restrict image domains and avoid proxying unauthorized assets.
- [ ] Compose data pages as authenticated Server Components. Client interactive forms use React Hook Form + Zod resolver and server validation. Narrow TanStack Query use to live status, mutations and cursor paging. Sync event filters to URL query params. Provide optimistic toggles only with rollback on error (or simply await mutation for MVP).
- [ ] Status semantics: Healthy = last valid scan within cadence + grace; Delayed = due but late; Degraded = recent failures; Paused = manually/automatically disabled; Never checked; Unsupported = event capability unavailable. Show last successful check independently from last attempt. UI must not treat an error as healthy.
- [ ] Rules: select retailer/source, allowed events, categories, size(s), colors, verified channel and enable/disable. Hide or disable unsupported filters, explain capability. Show effective poll interval, not unrealistic adjustable seconds. Save/Pause controls with loading and outcome feedback.
- [ ] Alert feed cards: retailer, event type, image if approved, name, detected time, color/size where known, optional price, direct canonical link; accessible labels. Use local time zone formatting via `Intl.DateTimeFormat`. No speculative release timestamp.
- [ ] Error/empty cases: no rules, baseline in progress, no matching alerts, worker offline, source blocked, email disabled, unauthorized/errors, empty feed. Never leak raw provider errors or private source internals.
- [ ] Accessibility: keyboard/tab order, semantic forms and buttons, visible focus, labeled inputs and icon buttons, sufficient contrast, loading status announced as appropriate, no color-only meaning. Test narrow mobile and desktop. Limit client bundles; no worker libraries in web imports.

### React capstone requirements integrated into UI tasks
- [ ] Vite SPA: 4+ accessible React Router routes (Dashboard, Monitors, Alerts, Settings) with working navigation, auth-appropriate fixture mode and a typed data source. Use useful route-level lazy-loading and route error boundaries.
- [ ] Zustand typed shared UI store persists only harmless UI preferences (never auth or API results); selectors limit rerenders. TanStack Query owns fetches, caching, loading/error/retry and invalidation. Explicit query keys, staleness and refresh policy; test both store and queries.
- [ ] Reusable, framework-neutral components in `packages/ui`: at minimum `RetailerCard`, `AlertCard`, `RuleForm`; add documented props, fixtures, variants and error/loading/empty states in Storybook, accessible keyboard stories and component tests. Use adapters for router-specific links.
- [ ] Tag the SPA evidence (`capstone/react-spa`), retain routes, Storybook static build and CI artifacts. Migrate shared feature components and client state into Next pages. Next app must show real Server Components / SSR, a validated route handler or server action handling a form, server-side data fetching with deliberate cache/no-store policy, and deployment.

### Frontend completion gate
Build with fake fixtures, then real server DTOs. Sign in using Cognito or guarded local fixture issuer, subscribe to Fabletics, change event rules, trigger a test message, inspect the recent activity and open an approved product URL. Validate at 375px / 768px / desktop, keyboard-only, and a real phone. No sensitive credentials in browser bundle/network responses or public logs.
