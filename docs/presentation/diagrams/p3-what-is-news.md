# From an email or a page to news

```mermaid
flowchart LR
  M[Email] --> G{"Recorded sender, valid signature?"}
  G -->|no| I[Ignored, not opened]
  G -->|yes| R[Reader for that retailer]
  R --> N{News, or a reminder?}
  P[Page] --> F[Approved address only]
  F --> Q{The listing we know?}
  Q -->|no| S[Set aside for a person]
  Q -->|yes| C{New product, color or restock?}
  N -->|news| E[Event]
  C -->|yes| E
  N -->|reminder| K[Remembered only]
  C -->|no| K
```

Nothing runs this on a schedule until P4. The readers were shaped by real emails that are not in this repo, and the tests use invented ones.
