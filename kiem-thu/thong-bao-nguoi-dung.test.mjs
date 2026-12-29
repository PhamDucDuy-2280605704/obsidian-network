import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Notification routes use server authentication and private RPCs", async () => {
  const page = await read("src/app/notifications/page.tsx");
  const preferences = await read("src/app/notifications/preferences/page.tsx");
  assert.match(page, /supabase\.auth\.getUser\(\)/);
  assert.match(page, /list_my_notifications/);
  assert.match(page, /count_my_unread_notifications/);
  assert.match(page, /before_created_at/);
  assert.match(page, /before_id/);
  assert.match(preferences, /supabase\.auth\.getUser\(\)/);
  assert.match(preferences, /notification_preferences/);
});

test("Notification actions call recipient-scoped RPCs and update only current-user preferences", async () => {
  const actions = await read("src/app/actions/notifications.ts");
  assert.match(actions, /mark_notification_read/);
  assert.match(actions, /mark_all_notifications_read/);
  assert.match(actions, /expected_user_id/);
  assert.match(actions, /user_id:\s*user\.id/);
  assert.doesNotMatch(actions, /createSupabaseServiceRoleClient|SERVICE_ROLE_KEY/);
});

test("Notification migration separates Workspace event content from personal inbox state", async () => {
  const sql = await read("supabase/migrations/20261125130000_in_app_notifications.sql");
  assert.match(sql, /CREATE TABLE public\.workspace_notification_events/);
  assert.match(sql, /CREATE TABLE public\.notifications/);
  assert.match(sql, /CREATE TABLE public\.notification_preferences/);
  assert.match(sql, /GRANT UPDATE \(user_id, invitation_updates_enabled, workspace_activity_enabled\)/);
  assert.match(sql, /workspace_audit_create_notification/);
  assert.match(sql, /recipient_user_id = \(SELECT auth\.uid\(\)\)/);
  assert.match(sql, /workspace_notification_events_select_for_platform_admin/);
  assert.match(sql, /workspace_audit_logs_select_for_platform_admin/);
  assert.match(sql, /private\.can_read_workspace/);
  assert.doesNotMatch(sql, /GRANT\s+(?:INSERT|UPDATE|DELETE).*platform_admins/i);
});

test("Platform Admin read access does not grant Workspace mutation authority", async () => {
  const sql = await read("supabase/migrations/20261125130000_in_app_notifications.sql");
  assert.match(sql, /private\.current_workspace_role\(p_workspace_id\) IS DISTINCT FROM 'owner'/);
  assert.match(sql, /private\.can_read_workspace\(p_workspace_id\)/);
  assert.match(sql, /CREATE POLICY workspace_audit_logs_select_for_platform_admin/);
  assert.match(sql, /CREATE POLICY notifications_select_own/);
  assert.match(sql, /CREATE POLICY notification_preferences_select_own/);
});


test("Notification preferences has its own loading boundary to avoid a blocking nested route", async () => {
  const loading = await read("src/app/notifications/preferences/loading.tsx");
  const shared = await read("src/components/private/private-loading.tsx");
  assert.match(loading, /export default function/);
  assert.match(loading, /<PrivateLoading current="notifications"/);
  assert.match(shared, /role="status"/);
});

test("Notifications center exposes a system-only filter and separates the two unread sources", async () => {
  const page = await read("src/app/notifications/page.tsx");
  assert.match(page, /\{ value: "system", label: "Hệ thống" \}/);
  assert.match(page, /filter === "system" \? "all" : filter/);
  assert.match(page, /showWorkspaceNotifications = filter !== "system"/);
  assert.match(page, /HỆ THỐNG CHƯA ĐỌC/);
  assert.match(page, /WORKSPACE CHƯA ĐỌC/);
  assert.match(page, /p_limit: SYSTEM_NOTIFICATION_LIMIT/);
  assert.match(page, /SYSTEM_NOTIFICATION_LIMIT = 100/);
});

test("Workspace bulk-read control clearly states its scope and individual actions preserve the selected filter", async () => {
  const page = await read("src/app/notifications/page.tsx");
  const actions = await read("src/app/actions/notifications.ts");
  assert.match(page, /Đánh dấu tất cả thông báo Workspace đã đọc/);
  assert.match(page, /showWorkspaceNotifications && \["all", "unread"\]\.includes\(filter\)/);
  assert.match(page, /name="return_filter" value=\{filter\}/);
  assert.match(actions, /function notificationReturnPath\(formData: FormData\)/);
  assert.match(actions, /NOTIFICATION_FILTERS\.has\(requestedFilter\)/);
  assert.match(actions, /redirect\(notificationReturnPath\(formData\)\)/);
  assert.doesNotMatch(actions, /redirect\(String\(formData\.get\("return_filter"\)/);
});

test("System notification read remains recipient-scoped and does not write read markers directly", async () => {
  const actions = await read("src/app/actions/notifications.ts");
  const migration = await read("supabase/migrations/20261227063319_system_notification_read_markers_server_managed.sql");
  assert.match(actions, /mark_my_system_notification_read/);
  assert.doesNotMatch(actions, /\.from\("system_notification_reads"\)/);
  assert.match(migration, /REVOKE INSERT, UPDATE ON TABLE public\.system_notification_reads/);
});
