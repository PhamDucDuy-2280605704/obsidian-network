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

test("Admin notification UI keeps broadcast/direct-send and requires confirmation before delete", async () => {
  const page = await read("src/app/admin/notifications/page.tsx");
  assert.match(page, /adminCreateSystemNotificationAction/);
  assert.match(page, /adminDeleteSystemNotificationAction/);
  assert.match(page, /Toàn bộ người dùng/);
  assert.match(page, /<details>/);
  assert.match(page, /Xác nhận xóa/);
  assert.match(page, /không thể hoàn tác/i);
  assert.match(page, /requirePlatformAdmin\("\/admin\/notifications"\)/);
  assert.match(page, /robots/);
});

test("Admin notification Server Actions call atomic service-role RPCs, not split table writes", async () => {
  const actions = await read("src/app/admin/actions.ts");
  const createStart = actions.indexOf("export async function adminCreateSystemNotificationAction");
  const deleteStart = actions.indexOf("export async function adminDeleteSystemNotificationAction");
  assert.ok(createStart >= 0 && deleteStart > createStart, "thiếu create/delete action hoặc thứ tự không hợp lý");
  const settingsStart = actions.indexOf("export async function adminUpsertSettingAction", deleteStart);
  const createAction = actions.slice(createStart, deleteStart);
  const deleteAction = actions.slice(deleteStart, settingsStart);

  for (const action of [createAction, deleteAction]) {
    assert.match(action, /requireAdmin\(\)/);
    assert.match(action, /service\.rpc\(/);
    assert.match(action, /p_actor_admin_id:\s*user\.id/);
    assert.match(action, /revalidatePath\("\/admin\/notifications"\)/);
    assert.match(action, /revalidatePath\("\/notifications"\)/);
    assert.match(action, /revalidatePath\("\/overview"\)/);
  }
  assert.match(createAction, /admin_create_system_notification/);
  assert.match(createAction, /UUID_PATTERN\.test\(targetUserId\)/);
  assert.doesNotMatch(createAction, /\.from\("system_notifications"\)\.insert/);
  assert.match(deleteAction, /admin_delete_system_notification/);
  assert.match(deleteAction, /UUID_PATTERN\.test\(notificationId\)/);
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
  const runner = await read("tests/admin-notifications-sql.test.mjs");
  assert.match(runner, /OBSIDIAN_PG_TEST_LOCAL/);
  assert.match(runner, /admin_system_notification_audit_atomic\.test\.sql/);
});
