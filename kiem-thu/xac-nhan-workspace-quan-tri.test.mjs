import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function exportedAction(source, name) {
  const marker = `export async function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `thiếu Server Action ${name}`);
  const next = source.indexOf("\nexport async function ", start + marker.length);
  return source.slice(start, next < 0 ? source.length : next);
}

function sqlFunction(source, name) {
  const marker = `CREATE OR REPLACE FUNCTION public.${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `thiếu PostgreSQL function ${name}`);
  const next = source.indexOf("CREATE OR REPLACE FUNCTION", start + marker.length);
  return source.slice(start, next < 0 ? source.length : next);
}

test("Admin Workspace UI requires a separate typed confirmation for archive and restore", async () => {
  const page = await read("src/app/admin/workspaces/page.tsx");
  assert.match(page, /<details className=\{styles\.deleteDetails\}>/);
  assert.match(page, /<summary className=\{`\$\{styles\.actionButton\}/);
  assert.match(page, /action=\{adminSetWorkspaceArchivedAction\}/);
  assert.match(page, /name="confirmation" type="text"/);
  assert.match(page, /pattern=\{row\.status === "active" \? "LUU_TRU" : "KHOI_PHUC"\}/);
  assert.match(page, /Hãy nhập <code>\{row\.status === "active" \? "LUU_TRU" : "KHOI_PHUC"\}<\/code>/);
  assert.match(page, /khôi phục Workspace không tự mở lại các lời mời đã bị thu hồi/i);
  assert.match(page, /archive-confirm-required/);
  assert.match(page, /restore-confirm-required/);
  assert.match(page, /role=\{statusSucceeded \? "status" : "alert"\}/);
});

test("Server Action rejects a missing or incorrect confirmation before writing audit or calling RPC", async () => {
  const source = await read("src/app/admin/actions.ts");
  const body = exportedAction(source, "adminSetWorkspaceArchivedAction");
  const requireIndex = body.indexOf("requireAdmin()");
  const expectedIndex = body.indexOf('operation === "archive" ? "LUU_TRU" : "KHOI_PHUC"');
  const rejectIndex = body.indexOf("confirmation !== expectedConfirmation");
  const auditIndex = body.indexOf("writeAdminLog(service, user.id, requestedAction");
  const archiveRpcIndex = body.indexOf('supabase.rpc("admin_archive_workspace"');
  const restoreRpcIndex = body.indexOf('supabase.rpc("admin_restore_workspace"');
  assert.ok(requireIndex >= 0, "Server Action phải xác minh phiên Admin");
  assert.ok(expectedIndex > requireIndex, "mã xác nhận phải được chọn theo thao tác hợp lệ");
  assert.ok(rejectIndex > expectedIndex, "Server Action phải so sánh mã xác nhận");
  assert.ok(auditIndex > rejectIndex, "không được ghi audit hoặc bắt đầu thao tác khi chưa xác nhận");
  assert.ok(archiveRpcIndex > auditIndex, "Archive RPC phải chạy sau audit yêu cầu");
  assert.ok(restoreRpcIndex > auditIndex, "Restore RPC phải chạy sau audit yêu cầu");
  assert.doesNotMatch(body, /\.rpc\(operation\s*===/);
  assert.match(body, /status=\$\{operation\}-confirm-required/);
  assert.match(body, /const confirmation = String\(formData\.get\("confirmation"\) \?\? ""\);/);
  assert.doesNotMatch(body, /formData\.get\("confirmation"\)[^;]*\.trim\(\)/);
});

test("Archive/restore action validates operation and workspace UUID server-side", async () => {
  const source = await read("src/app/admin/actions.ts");
  const body = exportedAction(source, "adminSetWorkspaceArchivedAction");
  assert.match(body, /UUID_PATTERN\.test\(workspaceId\)/);
  assert.match(body, /!\["archive", "restore"\]\.includes\(operation\)/);
  assert.match(body, /const \{ user, service \} = await requireAdmin\(\)/);
  assert.match(source, /async function requireAdmin\(\)[\s\S]*?rpc\("current_user_is_platform_admin"\)/);
  assert.match(body, /p_workspace_id: workspaceId/);
});

test("Archive and restore actions preserve request, completion and failure audit events", async () => {
  const source = await read("src/app/admin/actions.ts");
  const body = exportedAction(source, "adminSetWorkspaceArchivedAction");
  assert.match(body, /workspace_archive_requested/);
  assert.match(body, /workspace_restore_requested/);
  assert.match(body, /workspace_archived_by_admin/);
  assert.match(body, /workspace_restored_by_admin/);
  assert.match(body, /workspace_archive_failed/);
  assert.match(body, /workspace_restore_failed/);
  assert.match(body, /if \(!\(await writeAdminLog\(service, user\.id, requestedAction/);
  assert.match(body, /writeAdminLogBestEffort\(service, user\.id, failedAction/);
  assert.match(body, /if \(!\(await writeAdminLog\(service, user\.id, completedAction/);
});

test("Successful archive/restore revalidates both Admin and affected Workspace pages", async () => {
  const source = await read("src/app/admin/actions.ts");
  const body = exportedAction(source, "adminSetWorkspaceArchivedAction");
  assert.match(body, /revalidatePath\("\/admin\/workspaces"\)/);
  assert.match(body, /revalidatePath\(`\/admin\/workspaces\/\$\{workspaceId\}`\)/);
  assert.match(body, /revalidatePath\("\/admin"\)/);
  assert.match(body, /revalidatePath\(`\/workspace\/\$\{workspaceId\}`\)/);
  assert.match(body, /revalidatePath\("\/overview"\)/);
});

test("Database archive RPC is Platform-Admin-only, locks the Workspace and revokes pending invitations atomically", async () => {
  const sql = await read("supabase/migrations/20261223120000_separate_admin_portal.sql");
  const body = sqlFunction(sql, "admin_archive_workspace");
  assert.match(body, /SECURITY DEFINER/);
  assert.match(body, /SET search_path = ''/);
  assert.match(body, /auth\.uid\(\) IS NULL OR NOT private\.is_platform_admin\(\)/);
  assert.match(body, /FOR UPDATE/);
  assert.match(body, /status = 'revoked'/);
  assert.match(body, /revoked_at = pg_catalog\.now\(\)/);
  assert.match(body, /invitation_revoked/);
  assert.match(body, /status = 'archived'/);
  assert.match(body, /archived_at = pg_catalog\.now\(\)/);
  assert.match(body, /workspace_archived/);
});

test("Database restore RPC is Platform-Admin-only and does not reopen revoked invitations", async () => {
  const sql = await read("supabase/migrations/20261223120000_separate_admin_portal.sql");
  const body = sqlFunction(sql, "admin_restore_workspace");
  assert.match(body, /SECURITY DEFINER/);
  assert.match(body, /SET search_path = ''/);
  assert.match(body, /auth\.uid\(\) IS NULL OR NOT private\.is_platform_admin\(\)/);
  assert.match(body, /IF v_status <> 'archived'/);
  assert.match(body, /SET status = 'active', archived_at = NULL, archived_by = NULL/);
  assert.match(body, /workspace_restored/);
  assert.doesNotMatch(body, /UPDATE public\.workspace_invitations/);
});
