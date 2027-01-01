# 0002 Postgres is the truth; the queue can be lost

Status: accepted, 2026-12-31. Rules: DATA-1, ARCH-5.

**Decision.** Catalog, events, due work and pending deliveries are rows in Postgres, written in one transaction. BullMQ on
Valkey only says "look now". If the queue is emptied, a reconciler rebuilds it from the rows.

**Why.** A lost job would be a lost alert. Unique constraints in one database are the final guard against duplicates.

**Rejected.** The queue as the record: faster to write, and gone when Valkey is. Postgres alone as the queue: it would work at
this size, but gives up BullMQ's scheduling and retries, which the plan chose.

**Cost.** Two stores to run, and reconciliation code that must itself be tested.
