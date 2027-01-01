# How the pieces connect after P1

```mermaid
flowchart LR
  B[Browser] -->|page| W[Next.js web]
  W -->|"GET /api/v1/status, server side"| A[Express API]
  A -->|select 1| P[(Postgres)]
  S[Vite SPA] -->|same-origin /api/v1/status| A
  K[Worker] --> P
  K --> V[(Valkey)]
  T[Tests] --> F[Fake retailer]
```

Only health travels these paths so far. The worker does no work until P4, and only tests use the fake retailer.
