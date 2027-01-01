-- Rows stored before these rules are brought into line first. What cannot be repaired without a choice makes the migration
-- fail and change nothing: an event whose color belongs to another product, or one person's address stored twice in
-- different letter case. Repair the rows, mark the migration rolled back with "prisma migrate resolve", and run it again.
UPDATE "notification_deliveries" SET "next_attempt_at" = now() WHERE "state" = 'PENDING' AND "next_attempt_at" IS NULL;
UPDATE "monitors" SET "next_due_at" = now() WHERE "enabled" AND "next_due_at" IS NULL;
UPDATE "events" SET "colorway_id" = "variants"."colorway_id"
  FROM "variants" WHERE "variants"."id" = "events"."variant_id" AND "events"."colorway_id" IS NULL;

-- DropForeignKey
ALTER TABLE "events" DROP CONSTRAINT "events_colorway_id_fkey";

-- DropForeignKey
ALTER TABLE "events" DROP CONSTRAINT "events_product_id_fkey";

-- DropForeignKey
ALTER TABLE "events" DROP CONSTRAINT "events_variant_id_fkey";

-- DropForeignKey
ALTER TABLE "manual_scan_requests" DROP CONSTRAINT "manual_scan_requests_operator_id_fkey";

-- AlterTable
ALTER TABLE "manual_scan_requests" ALTER COLUMN "operator_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "notification_deliveries" ALTER COLUMN "next_attempt_at" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "colorways_id_product_id_key" ON "colorways"("id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "products_id_retailer_id_key" ON "products"("id", "retailer_id");

-- CreateIndex
CREATE UNIQUE INDEX "variants_id_colorway_id_key" ON "variants"("id", "colorway_id");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_product_id_retailer_id_fkey" FOREIGN KEY ("product_id", "retailer_id") REFERENCES "products"("id", "retailer_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_colorway_id_product_id_fkey" FOREIGN KEY ("colorway_id", "product_id") REFERENCES "colorways"("id", "product_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_variant_id_colorway_id_fkey" FOREIGN KEY ("variant_id", "colorway_id") REFERENCES "variants"("id", "colorway_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "manual_scan_requests" ADD CONSTRAINT "manual_scan_requests_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Written by hand from here: what schema.prisma cannot express.

-- "next_due_at <= now()" never matches an empty time, so work without one would wait forever and nothing would report it.
ALTER TABLE "monitors" ADD CONSTRAINT "monitors_due_check" CHECK (NOT "enabled" OR "next_due_at" IS NOT NULL);
ALTER TABLE "notification_deliveries"
  ADD CONSTRAINT "notification_deliveries_due_check" CHECK ("state" <> 'PENDING' OR "next_attempt_at" IS NOT NULL);

-- A two-column key is not checked while either column is empty. Without this, a variant alone would escape its key.
ALTER TABLE "events"
  ADD CONSTRAINT "events_variant_colorway_check" CHECK ("variant_id" IS NULL OR "colorway_id" IS NOT NULL);

-- Ada@example.com and ada@example.com are one inbox, which would get every alert twice. The address keeps the letters its
-- owner typed.
CREATE UNIQUE INDEX "notification_channels_recipient_key"
  ON "notification_channels"("user_id", "type", lower("recipient"));
