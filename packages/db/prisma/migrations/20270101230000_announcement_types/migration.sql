-- New kinds of source and event. In a migration of their own, because Postgres lets nothing use a new value of a type in the
-- same transaction that adds it, and the checks in the next migration do.
ALTER TYPE "EventType" ADD VALUE 'DROP_ANNOUNCED';
ALTER TYPE "EventType" ADD VALUE 'RESTOCK_ANNOUNCED';
ALTER TYPE "EventType" ADD VALUE 'SALE_ANNOUNCED';
ALTER TYPE "SourceMode" ADD VALUE 'EMAIL';
