-- A source can be switched on only once its permission is recorded (SRC-1, SCN-48). One that is on without it is switched off here:
-- nothing has ever been read from a source, so nobody loses anything.
UPDATE "sources" SET "active" = false WHERE "active" AND "policy_checked_at" IS NULL;
ALTER TABLE "sources" ADD CONSTRAINT "sources_approval_check" CHECK (NOT "active" OR "policy_checked_at" IS NOT NULL);
