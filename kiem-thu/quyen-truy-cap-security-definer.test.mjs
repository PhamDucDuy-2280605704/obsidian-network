import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sql = readFileSync(new URL("../supabase/tests/security_definer_access.test.sql", import.meta.url), "utf8");

test("security pgTAP covers empty search_path and anon isolation for all public SECURITY DEFINER functions", () => {
  assert.match(sql, /Every public SECURITY DEFINER function pins an empty search_path/);
  assert.match(sql, /No public SECURITY DEFINER function is executable by anon/);
  assert.match(sql, /p\.prosecdef/);
  assert.match(sql, /search_path=""/);
});

test("server-only RPC assertions restrict Admin notification and invitation delivery mutations", () => {
  assert.match(sql, /admin_create_system_notification/);
  assert.match(sql, /admin_delete_system_notification/);
  assert.match(sql, /record_workspace_invitation_delivery/);
  assert.match(sql, /complete_account_deletion_request/);
  assert.match(sql, /service_role/);
  assert.match(sql, /authenticated/);
});

test("database tests assert Platform Admin and Workspace Owner guards inside RPC definitions", () => {
  assert.match(sql, /private\.require_platform_admin\(\)/);
  assert.match(sql, /private\.is_platform_admin\(\)/);
  assert.match(sql, /private\.current_workspace_role/);
});

test("database tests assert invitation identity verification and expiration", () => {
  assert.match(sql, /email_confirmed_at/);
  assert.match(sql, /email_normalized/);
  assert.match(sql, /expires_at/);
});

test("database tests assert recipient-scoped inbox RPCs and server-managed RLS tables", () => {
  assert.match(sql, /recipient_user_id/);
  assert.match(sql, /target_user_id/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /Browser roles have no direct table privileges/);
  assert.match(sql, /relrowsecurity/);
});

test("SYSTEM_NOTIFICATION_TABLE_ACL_REGRESSION_V1: browser roles have recipient-scoped SELECT only on system notification tables", () => {
  assert.ok(sql.includes("System notification tables are recipient-readable by authenticated and writable only by service_role"));
  assert.ok(sql.includes("System notification tables keep RLS and expose only recipient-scoped SELECT policies to browser roles"));
  assert.ok(sql.includes("system_notifications_read_recipient"));
  assert.ok(sql.includes("system_notification_reads_select_own"));
  assert.ok(sql.includes("has_table_privilege('authenticated', 'public.system_notifications', 'INSERT')"));
  assert.ok(sql.includes("has_table_privilege('authenticated', 'public.system_notification_reads', 'UPDATE')"));
  assert.ok(sql.includes("has_table_privilege('service_role', 'public.system_notification_reads', 'DELETE')"));
  const migration = readFileSync(new URL("../supabase/migrations/20261223120000_separate_admin_portal.sql", import.meta.url), "utf8");
  const hardening = readFileSync(new URL("../supabase/migrations/20261227130000_system_notification_read_markers_server_managed.sql", import.meta.url), "utf8");
  assert.ok(migration.includes("GRANT SELECT ON TABLE public.system_notifications TO authenticated"));
  assert.ok(migration.includes("GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_notification_reads TO service_role"));
  assert.ok(hardening.includes("REVOKE INSERT, UPDATE ON TABLE public.system_notification_reads"));
  assert.ok(hardening.includes("DROP POLICY IF EXISTS system_notification_reads_insert_own"));
  assert.ok(hardening.includes("DROP POLICY IF EXISTS system_notification_reads_update_own"));
});
