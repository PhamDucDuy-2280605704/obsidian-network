import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

async function getAtomicMigration() {
  const files = await readdir(path.join(root, "supabase", "migrations"));
  const matches = files.filter((name) => /^\d+_admin_system_notification_audit_atomic\.sql$/.test(name));
  assert.equal(matches.length, 1, "phải có đúng một migration Admin notification atomic được tạo bằng Supabase CLI");
  return read(path.join("supabase", "migrations", matches[0]));
}

test("Admin notification UI keeps explicit broadcast/direct-send and confirmation before delete", async () => {
  const page = await read("src/app/admin/notifications/page.tsx");
  const picker = await read("src/components/admin/notification-recipient-picker.tsx");
  assert.match(page, /adminCreateSystemNotificationV3Action/);
  assert.match(page, /adminDeleteSystemNotificationAction/);
  assert.match(page, /NotificationRecipientPicker/);
  assert.match(picker, /Toàn bộ người dùng/);
  assert.match(picker, /Một tài khoản cụ thể/);
  assert.match(picker, /name="recipient_mode"/);
  assert.match(page, /<details>/);
  assert.match(page, /Xác nhận xóa/);
  assert.match(page, /không thể hoàn tác/i);
  assert.match(page, /requirePlatformAdmin\("\/admin\/notifications"\)/);
  assert.match(page, /robots/);
});

test("Admin notification Server Actions use atomic service-role RPCs across the V3 action module", async () => {
  const createSource = await read("src/app/admin/notifications/actions.ts");
  const deleteSource = await read("src/app/admin/actions.ts");
  const createStart = createSource.indexOf("export async function adminCreateSystemNotificationV3Action");
  assert.ok(createStart >= 0, "thiếu V3 create action");
  const createAction = createSource.slice(createStart);
  const deleteStart = deleteSource.indexOf("export async function adminDeleteSystemNotificationAction");
  assert.ok(deleteStart >= 0, "thiếu delete action");
  const settingsStart = deleteSource.indexOf("export async function adminUpsertSettingAction", deleteStart);
  assert.ok(settingsStart > deleteStart, "không xác định được phần thân delete action");
  const deleteAction = deleteSource.slice(deleteStart, settingsStart);

  assert.match(createAction, /requireAdminService\(\)/);
  assert.match(createAction, /service\.rpc\("admin_create_system_notification"/);
  assert.match(createAction, /p_actor_admin_id:\s*user\.id/);
  assert.match(createAction, /recipientMode !== "all" && recipientMode !== "specific"/);
  assert.match(createAction, /service\.auth\.admin\.getUserById\(submittedTargetUserId\)/);
  assert.match(createAction, /revalidatePath\("\/admin\/notifications"\)/);
  assert.match(createAction, /revalidatePath\("\/notifications"\)/);
  assert.match(createAction, /revalidatePath\("\/overview"\)/);
  assert.doesNotMatch(createAction, /\.from\("system_notifications"\)\.insert/);

  assert.match(deleteAction, /requireAdmin\(\)/);
  assert.match(deleteAction, /service\.rpc\("admin_delete_system_notification"/);
  assert.match(deleteAction, /p_actor_admin_id:\s*user\.id/);
  assert.match(deleteAction, /revalidatePath\("\/admin\/notifications"\)/);
  assert.match(deleteAction, /revalidatePath\("\/notifications"\)/);
  assert.match(deleteAction, /revalidatePath\("\/overview"\)/);
  assert.match(deleteAction, /deleted !== true/);
  assert.doesNotMatch(deleteAction, /\.from\("system_notifications"\)\.delete/);
});

test("Atomic notification migration validates actor, uses safe search_path and grants RPC only to service_role", async () => {
  const sql = await getAtomicMigration();
  for (const name of ["admin_create_system_notification", "admin_delete_system_notification"]) {
    const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    assert.ok(start >= 0, `thiếu hàm ${name}`);
    const next = sql.indexOf("CREATE OR REPLACE FUNCTION", start + 1);
    const body = sql.slice(start, next < 0 ? sql.length : next);
    assert.match(body, /SECURITY DEFINER/);
    assert.match(body, /SET search_path = ''/);
    assert.match(body, /public\.platform_admins/);
    assert.match(body, /Platform Admin access required/);
  }
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_create_system_notification[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_delete_system_notification[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_create_system_notification[\s\S]*?TO service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_delete_system_notification[\s\S]*?TO service_role/);

  const deleteStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.admin_delete_system_notification(");
  const deleteBody = sql.slice(deleteStart, sql.indexOf("-- Server-only RPCs", deleteStart));
  assert.ok(deleteBody.indexOf("DELETE FROM public.system_notifications") < deleteBody.indexOf("INSERT INTO public.platform_admin_action_logs"));
  assert.match(deleteBody, /IF NOT FOUND THEN\s+RETURN false;/);
  assert.match(deleteBody, /RETURN true;/);

  const createStart = sql.indexOf("CREATE OR REPLACE FUNCTION public.admin_create_system_notification(");
  const createBody = sql.slice(createStart, deleteStart);
  assert.ok(createBody.indexOf("INSERT INTO public.system_notifications") < createBody.indexOf("INSERT INTO public.platform_admin_action_logs"));
});

test("PostgreSQL integration test covers role isolation, atomic create/delete and read-marker cascade", async () => {
  const sql = await read("supabase/tests/admin_system_notification_audit_atomic.test.sql");
  assert.match(sql, /BEGIN;/i);
  assert.match(sql, /ROLLBACK;\s*$/i);
  assert.match(sql, /has_function_privilege\('authenticated'/);
  assert.match(sql, /admin_create_system_notification/);
  assert.match(sql, /admin_delete_system_notification/);
  assert.match(sql, /system_notification_reads/);
  assert.match(sql, /platform_admin_action_logs/);
  assert.match(sql, /finish\(\)/i);
  const runner = await read("kiem-thu/thong-bao-quan-tri-postgres-local.test.mjs");
  assert.match(runner, /OBSIDIAN_PG_TEST_LOCAL/);
  assert.match(runner, /admin_system_notification_audit_atomic\.test\.sql/);
});

// SYSTEM_NOTIFICATION_READ_MARKER_HARDENING
test("System notification read markers are writable only through the recipient-scoped RPC", async () => {
  const migration = await read("supabase/migrations/20261227063319_system_notification_read_markers_server_managed.sql");
  const integration = await read("supabase/tests/admin_system_notification_audit_atomic.test.sql");
  const actions = await read("src/app/actions/notifications.ts");
  assert.match(migration, /REVOKE INSERT, UPDATE ON TABLE public\.system_notification_reads[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /DROP POLICY IF EXISTS system_notification_reads_insert_own/);
  assert.match(migration, /DROP POLICY IF EXISTS system_notification_reads_update_own/);
  assert.match(integration, /has_table_privilege\('authenticated',[\s\S]*system_notification_reads[\s\S]*'INSERT'/);
  assert.match(integration, /has_table_privilege\('authenticated',[\s\S]*system_notification_reads[\s\S]*'UPDATE'/);
  assert.match(actions, /mark_my_system_notification_read/);
  assert.doesNotMatch(actions, /from\("system_notification_reads"\)/);
});
