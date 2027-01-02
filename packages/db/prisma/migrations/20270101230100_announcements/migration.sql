-- What retailers say by email (ADR 0010). Everything is added beside what exists: two columns become optional, and one check is
-- replaced by a stricter one that every stored row already meets.

-- CreateEnum
CREATE TYPE "InboxHealth" AS ENUM ('UNKNOWN', 'HEALTHY', 'DEGRADED', 'ACCESS_LOST');

-- CreateEnum
CREATE TYPE "MailOutcome" AS ENUM ('IGNORED', 'UNREADABLE', 'READ');

-- CreateEnum
CREATE TYPE "AnnouncementKind" AS ENUM ('DROP', 'RESTOCK', 'SALE');

-- CreateEnum
CREATE TYPE "ReleasePrecision" AS ENUM ('TIME', 'DAY', 'UNKNOWN');

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "announcement_id" UUID,
ADD COLUMN     "announcement_kind" "AnnouncementKind",
ALTER COLUMN "product_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "watch_rules" ADD COLUMN     "retailer_id" UUID,
ALTER COLUMN "monitor_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "inboxes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "position" TEXT,
    "connected_at" TIMESTAMPTZ(3) NOT NULL,
    "last_success_at" TIMESTAMPTZ(3),
    "health" "InboxHealth" NOT NULL DEFAULT 'UNKNOWN',

    CONSTRAINT "inboxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "inbox_id" UUID NOT NULL,
    "external_id" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "outcome" "MailOutcome" NOT NULL,
    "retailer_id" UUID,
    "parser_version" TEXT,
    "handled_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "retailer_id" UUID NOT NULL,
    "first_message_id" UUID NOT NULL,
    "kind" "AnnouncementKind" NOT NULL,
    "name" TEXT NOT NULL,
    "release_precision" "ReleasePrecision" NOT NULL,
    "release_at" TIMESTAMPTZ(3),
    "release_on" DATE,
    "release_words" TEXT,
    "product_url" TEXT,
    "page_url" TEXT,
    "sale_percent_off" INTEGER,
    "sale_up_to" BOOLEAN,
    "sale_members_only" BOOLEAN,
    "first_announced_at" TIMESTAMPTZ(3) NOT NULL,
    "last_announced_at" TIMESTAMPTZ(3) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "inboxes_slug_key" ON "inboxes"("slug");

-- CreateIndex
CREATE INDEX "mail_messages_retailer_id_received_at_idx" ON "mail_messages"("retailer_id", "received_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "mail_messages_inbox_id_external_id_key" ON "mail_messages"("inbox_id", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_messages_id_retailer_id_key" ON "mail_messages"("id", "retailer_id");

-- CreateIndex
CREATE INDEX "announcements_retailer_id_kind_last_announced_at_idx" ON "announcements"("retailer_id", "kind", "last_announced_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "announcements_first_message_id_kind_key" ON "announcements"("first_message_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "announcements_id_retailer_id_kind_key" ON "announcements"("id", "retailer_id", "kind");

-- CreateIndex
CREATE INDEX "events_announcement_id_idx" ON "events"("announcement_id");

-- CreateIndex
CREATE INDEX "watch_rules_retailer_id_user_id_idx" ON "watch_rules"("retailer_id", "user_id");

-- AddForeignKey
ALTER TABLE "watch_rules" ADD CONSTRAINT "watch_rules_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_inbox_id_fkey" FOREIGN KEY ("inbox_id") REFERENCES "inboxes"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_retailer_id_fkey" FOREIGN KEY ("retailer_id") REFERENCES "retailers"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_first_message_id_retailer_id_fkey" FOREIGN KEY ("first_message_id", "retailer_id") REFERENCES "mail_messages"("id", "retailer_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_announcement_id_retailer_id_announcement_kind_fkey" FOREIGN KEY ("announcement_id", "retailer_id", "announcement_kind") REFERENCES "announcements"("id", "retailer_id", "kind") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Written by hand from here: what schema.prisma cannot express.

-- A rule watches one retailer, or one monitored page.
ALTER TABLE "watch_rules"
  ADD CONSTRAINT "watch_rules_target_check" CHECK (num_nonnulls("retailer_id", "monitor_id") = 1);

-- An event is about a product or an announcement, never both and never neither, and its type says which.
ALTER TABLE "events" DROP CONSTRAINT "events_subject_check";
ALTER TABLE "events"
  ADD CONSTRAINT "events_one_subject_check" CHECK (num_nonnulls("product_id", "announcement_id") = 1),
  -- A two-column key is not checked while either column is empty, so a color without its product would escape its key.
  ADD CONSTRAINT "events_colorway_product_check" CHECK ("colorway_id" IS NULL OR "product_id" IS NOT NULL),
  -- The key to the announcement holds this kind too, so a sale event cannot be about a drop.
  ADD CONSTRAINT "events_announcement_kind_check" CHECK (
    "announcement_kind" IS NOT DISTINCT FROM CASE "type"
      WHEN 'DROP_ANNOUNCED' THEN 'DROP'::"AnnouncementKind"
      WHEN 'RESTOCK_ANNOUNCED' THEN 'RESTOCK'::"AnnouncementKind"
      WHEN 'SALE_ANNOUNCED' THEN 'SALE'::"AnnouncementKind"
    END
  ),
  ADD CONSTRAINT "events_subject_check" CHECK (
    CASE "type"
      WHEN 'NEW_PRODUCT' THEN "product_id" IS NOT NULL
      WHEN 'NEW_COLORWAY' THEN "colorway_id" IS NOT NULL
      WHEN 'RESTOCK' THEN "variant_id" IS NOT NULL
      ELSE "announcement_id" IS NOT NULL
    END
  );

-- A mail we ignored came from no retailer we know. Any other names the retailer, and the reader that read it.
ALTER TABLE "mail_messages"
  ADD CONSTRAINT "mail_messages_retailer_check" CHECK (
    ("outcome" = 'IGNORED') = ("retailer_id" IS NULL) AND ("outcome" = 'IGNORED') = ("parser_version" IS NULL)
  );

-- Our own names and the mail service's ids, and no room for an address or a sentence.
ALTER TABLE "inboxes"
  ADD CONSTRAINT "inboxes_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") <= 60),
  ADD CONSTRAINT "inboxes_position_check" CHECK ("position" ~ '^[A-Za-z0-9_-]{1,64}$');
ALTER TABLE "mail_messages"
  ADD CONSTRAINT "mail_messages_external_id_check" CHECK ("external_id" ~ '^[A-Za-z0-9_-]{1,64}$'),
  ADD CONSTRAINT "mail_messages_parser_version_check" CHECK ("parser_version" ~ '^[A-Za-z0-9._-]{1,32}$');

ALTER TABLE "announcements"
  -- A date says exactly as much as we know: a day has no time, and an unknown date has no day.
  ADD CONSTRAINT "announcements_release_check" CHECK (
    ("release_precision" = 'TIME') = ("release_at" IS NOT NULL)
    AND ("release_precision" = 'DAY') = ("release_on" IS NOT NULL)
    AND ("release_precision" = 'UNKNOWN' OR "release_words" IS NOT NULL)
  ),
  ADD CONSTRAINT "announcements_sale_check" CHECK (
    ("kind" = 'SALE') = ("sale_up_to" IS NOT NULL)
    AND ("kind" = 'SALE') = ("sale_members_only" IS NOT NULL)
    AND ("kind" = 'SALE' OR "sale_percent_off" IS NULL)
  ),
  ADD CONSTRAINT "announcements_percent_check" CHECK ("sale_percent_off" BETWEEN 1 AND 99),
  ADD CONSTRAINT "announcements_order_check" CHECK ("first_announced_at" <= "last_announced_at"),
  ADD CONSTRAINT "announcements_revision_check" CHECK ("revision" >= 0),
  -- Short enough for a name and for the words of a date, and too short for the text of a mail.
  ADD CONSTRAINT "announcements_text_check" CHECK (
    char_length("name") BETWEEN 1 AND 200 AND char_length("release_words") BETWEEN 1 AND 200
  ),
  ADD CONSTRAINT "announcements_address_check" CHECK (
    "product_url" ~ '^https://[^/?#@[:space:]]+([/?#][^[:space:]]*)?$' AND char_length("product_url") <= 2048
    AND "page_url" ~ '^https://[^/?#@[:space:]]+([/?#][^[:space:]]*)?$' AND char_length("page_url") <= 2048
  );

-- Announcements are shared, like products. The worker writes them, and can never move one to another retailer or mail.
-- The API reads every column except which mail came first.
GRANT SELECT (id, retailer_id, kind, name, release_precision, release_at, release_on, release_words, product_url, page_url,
  sale_percent_off, sale_up_to, sale_members_only, first_announced_at, last_announced_at, revision)
  ON announcements TO drop_tracker_api;
GRANT SELECT ON announcements TO drop_tracker_worker;
GRANT INSERT ON announcements TO drop_tracker_worker;
GRANT UPDATE (release_precision, release_at, release_on, release_words, product_url, page_url, sale_percent_off, sale_up_to,
  sale_members_only, first_announced_at, last_announced_at, revision) ON announcements TO drop_tracker_worker;

-- The inbox is one person's mailbox, so the API sees neither it nor which mails came in. Which inbox there is, and since when
-- its mail may alert, is set up by hand and not by the worker.
GRANT SELECT ON inboxes TO drop_tracker_worker;
GRANT UPDATE (position, last_success_at, health) ON inboxes TO drop_tracker_worker;
GRANT SELECT, INSERT ON mail_messages TO drop_tracker_worker;
-- A mail may be read again by a newer reader.
GRANT UPDATE (outcome, retailer_id, parser_version, handled_at) ON mail_messages TO drop_tracker_worker;

-- A grant given by mistake later still shows the API nothing, because no policy names it.
ALTER TABLE inboxes ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE mail_messages ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY every_row ON inboxes TO drop_tracker_worker USING (true) WITH CHECK (true);
CREATE POLICY every_row ON mail_messages TO drop_tracker_worker USING (true) WITH CHECK (true);
