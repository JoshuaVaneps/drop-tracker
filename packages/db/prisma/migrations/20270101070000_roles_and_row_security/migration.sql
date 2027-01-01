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
GRANT SELECT ON test_delivery_requests, manual_scan_requests TO drop_tracker_api;
-- Only what a new request needs. The result belongs to the worker.
GRANT INSERT (id, user_id, channel_id, state, created_at, expires_at) ON test_delivery_requests TO drop_tracker_api;
GRANT INSERT (id, operator_id, monitor_id, status, requested_at) ON manual_scan_requests TO drop_tracker_api;
GRANT SELECT ON profiles TO drop_tracker_api;
GRANT INSERT (id, issuer, cognito_sub, timezone, created_at) ON profiles TO drop_tracker_api;
GRANT UPDATE (timezone) ON profiles TO drop_tracker_api;

-- The worker: scans, records and sends for everyone. It never sees who people are, and cannot change their rules.
GRANT SELECT ON retailers, sources, watch_rules, notification_channels TO drop_tracker_worker;
GRANT SELECT ON monitors TO drop_tracker_worker;
GRANT UPDATE (next_due_at, lease_token, lease_until, initialized_at, last_success_at, health) ON monitors TO drop_tracker_worker;
GRANT SELECT, INSERT, UPDATE ON products, colorways, variants, scan_runs, monitor_seen TO drop_tracker_worker;
GRANT SELECT, INSERT ON events TO drop_tracker_worker;
GRANT SELECT, INSERT, UPDATE ON worker_heartbeats TO drop_tracker_worker;
GRANT SELECT, INSERT ON notification_deliveries, notification_attempts TO drop_tracker_worker;
GRANT SELECT ON test_delivery_requests, manual_scan_requests TO drop_tracker_worker;
-- Progress and results only: never whose it is, where it goes, or when it was asked for.
GRANT UPDATE (state, attempt_count, next_attempt_at, first_sent_at, payload_hash, provider_id, last_error, lease_token, lease_until)
  ON notification_deliveries TO drop_tracker_worker;
GRANT UPDATE (outcome, sanitized_error, finished_at) ON notification_attempts TO drop_tracker_worker;
GRANT UPDATE (state, lease_token, lease_until, provider_id) ON test_delivery_requests TO drop_tracker_worker;
GRANT UPDATE (status, finished_at, result) ON manual_scan_requests TO drop_tracker_worker;

-- The person a transaction acts for. withActor() sets these for one transaction only. Unset, or left empty on a reused
-- connection, they are NULL, and NULL matches no row.
CREATE FUNCTION app_setting(name text) RETURNS text LANGUAGE sql STABLE
  RETURN nullif(current_setting(name, true), '');
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE
  RETURN app_setting('app.user_id')::uuid;
CREATE FUNCTION app_has_role(role text) RETURNS boolean LANGUAGE sql STABLE
  RETURN coalesce(role = ANY (string_to_array(app_setting('app.roles'), ',')), false);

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
-- A request starts unanswered, and now: an old date would hide it from a limit that counts recent requests. Prisma sends the
-- time from the API's clock, so a minute's difference is allowed.
CREATE POLICY own_rows ON test_delivery_requests TO drop_tracker_api
  USING (user_id = (SELECT app_user_id()))
  WITH CHECK (user_id = (SELECT app_user_id()) AND state = 'PENDING'
    AND created_at BETWEEN now() - interval '1 minute' AND now() + interval '1 minute');
-- Only an operator may ask for a scan. The API checks that too; this holds if a route forgets.
CREATE POLICY own_rows ON manual_scan_requests TO drop_tracker_api
  USING (operator_id = (SELECT app_user_id()) AND (SELECT app_has_role('OPERATOR')))
  WITH CHECK (operator_id = (SELECT app_user_id()) AND (SELECT app_has_role('OPERATOR')) AND status = 'REQUESTED'
    AND requested_at BETWEEN now() - interval '1 minute' AND now() + interval '1 minute');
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
