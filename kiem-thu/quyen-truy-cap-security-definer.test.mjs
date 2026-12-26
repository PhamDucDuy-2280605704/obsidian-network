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
