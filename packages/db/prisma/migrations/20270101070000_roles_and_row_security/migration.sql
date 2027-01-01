-- Who may touch what. Written by hand: Prisma describes neither roles nor row-level security.
--
-- The app never connects as the role that runs migrations. These two roles own nothing, and a role gets nothing that is
-- not listed here, so a new table is closed until a migration opens it. They cannot sign in yet: each environment turns
-- that on with its own password (scripts/db.mjs does it locally).

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'drop_tracker_api') THEN
    CREATE ROLE drop_tracker_api NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'drop_tracker_worker') THEN
    CREATE ROLE drop_tracker_worker NOLOGIN;
  END IF;
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO drop_tracker_api, drop_tracker_worker;

-- The API: reads the catalog, and manages what belongs to the person asking.
GRANT SELECT ON retailers, sources, monitors, products, colorways, variants, events TO drop_tracker_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON watch_rules TO drop_tracker_api;
GRANT SELECT, DELETE ON notification_channels TO drop_tracker_api;
-- No verified_at, and no change of recipient: a bug in the API cannot make an unproven address look proven.
GRANT INSERT (id, user_id, type, recipient, enabled, created_at, updated_at) ON notification_channels TO drop_tracker_api;
GRANT UPDATE (enabled, updated_at) ON notification_channels TO drop_tracker_api;
GRANT SELECT ON notification_deliveries, notification_attempts TO drop_tracker_api;
GRANT SELECT, INSERT ON test_delivery_requests, manual_scan_requests TO drop_tracker_api;
GRANT SELECT ON profiles TO drop_tracker_api;
GRANT INSERT (id, issuer, cognito_sub, timezone, created_at) ON profiles TO drop_tracker_api;
GRANT UPDATE (timezone) ON profiles TO drop_tracker_api;

-- The worker: scans, records and sends for everyone. It never sees who people are, and cannot change their rules.
GRANT SELECT ON retailers, sources, watch_rules, notification_channels TO drop_tracker_worker;
GRANT SELECT ON monitors TO drop_tracker_worker;
GRANT UPDATE (next_due_at, lease_token, lease_until, initialized_at, last_success_at, health) ON monitors TO drop_tracker_worker;
GRANT SELECT, INSERT, UPDATE ON products, colorways, variants, scan_runs, monitor_seen TO drop_tracker_worker;
GRANT SELECT, INSERT ON events TO drop_tracker_worker;
GRANT SELECT, INSERT, UPDATE ON notification_deliveries, notification_attempts, worker_heartbeats TO drop_tracker_worker;
GRANT SELECT, UPDATE ON test_delivery_requests, manual_scan_requests TO drop_tracker_worker;

-- The person a transaction acts for. withActor() sets these for one transaction only. Unset, or left empty on a reused
-- connection, they are NULL, and NULL matches no row.
CREATE FUNCTION app_setting(name text) RETURNS text LANGUAGE sql STABLE
  RETURN nullif(current_setting(name, true), '');
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE
  RETURN app_setting('app.user_id')::uuid;

-- FORCE applies the policies to the table's owner too. With no policy for a role, that role sees no rows.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_channels ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE watch_rules ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_deliveries ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE notification_attempts ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE test_delivery_requests ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE manual_scan_requests ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- A profile is found by its verified sign-in identity, before its id is known.
CREATE POLICY own_profile ON profiles TO drop_tracker_api
  USING (issuer = (SELECT app_setting('app.issuer')) AND cognito_sub = (SELECT app_setting('app.subject')))
  WITH CHECK (issuer = (SELECT app_setting('app.issuer')) AND cognito_sub = (SELECT app_setting('app.subject')));

-- Inside (SELECT ...), the setting is read once per query instead of once per row.
CREATE POLICY own_rows ON notification_channels TO drop_tracker_api
  USING (user_id = (SELECT app_user_id())) WITH CHECK (user_id = (SELECT app_user_id()));
CREATE POLICY own_rows ON watch_rules TO drop_tracker_api
  USING (user_id = (SELECT app_user_id())) WITH CHECK (user_id = (SELECT app_user_id()));
CREATE POLICY own_rows ON notification_deliveries TO drop_tracker_api
  USING (user_id = (SELECT app_user_id())) WITH CHECK (user_id = (SELECT app_user_id()));
CREATE POLICY own_rows ON test_delivery_requests TO drop_tracker_api
  USING (user_id = (SELECT app_user_id())) WITH CHECK (user_id = (SELECT app_user_id()));
CREATE POLICY own_rows ON manual_scan_requests TO drop_tracker_api
  USING (operator_id = (SELECT app_user_id())) WITH CHECK (operator_id = (SELECT app_user_id()));
CREATE POLICY own_rows ON notification_attempts FOR SELECT TO drop_tracker_api
  USING (EXISTS (
    SELECT FROM notification_deliveries d WHERE d.id = delivery_id AND d.user_id = (SELECT app_user_id())
  ));

-- The worker acts for everyone. What it may do is limited by the grants above.
CREATE POLICY every_row ON notification_channels FOR SELECT TO drop_tracker_worker USING (true);
CREATE POLICY every_row ON watch_rules FOR SELECT TO drop_tracker_worker USING (true);
CREATE POLICY every_row ON notification_deliveries TO drop_tracker_worker USING (true) WITH CHECK (true);
CREATE POLICY every_row ON notification_attempts TO drop_tracker_worker USING (true) WITH CHECK (true);
CREATE POLICY every_row ON test_delivery_requests TO drop_tracker_worker USING (true) WITH CHECK (true);
CREATE POLICY every_row ON manual_scan_requests TO drop_tracker_worker USING (true) WITH CHECK (true);
