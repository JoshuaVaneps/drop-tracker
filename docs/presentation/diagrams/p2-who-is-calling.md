# From a token to one person's rows

```mermaid
flowchart LR
  C[Caller] -->|access token| T{Good token?}
  T -->|no| R1[401]
  T -->|cannot check| R3[503]
  T -->|yes| G{Has a role?}
  G -->|no| R2[403]
  G -->|yes| W["withActor(): a transaction for one person"]
  W --> P[("Postgres returns only their rows")]
```

Only `GET /api/v1/me` uses this so far. A test issuer signs the tokens until Cognito arrives in P13.
