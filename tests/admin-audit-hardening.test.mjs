import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function actionBody(source, name, nextName) {
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `thiếu action ${name}`);
  const end = nextName ? source.indexOf(`export async function ${nextName}(`, start + 1) : source.length;
  assert.ok(end > start, `không xác định được phần thân ${name}`);
  return source.slice(start, end);
}

test("Admin audit insert kiểm tra lỗi và không coi insert thất bại là thành công", async () => {
  const source = await read("src/app/admin/actions.ts");
  const helperStart = source.indexOf("async function writeAdminLog(");
  const helperEnd = source.indexOf("async function writeAdminLogBestEffort(", helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = source.slice(helperStart, helperEnd);
  assert.match(helper, /const \{ error \} = await service\.from\("platform_admin_action_logs"\)\.insert/);
  assert.match(helper, /if \(error\)/);
  assert.match(helper, /return false/);
  assert.match(helper, /catch \(error\)/);
  assert.match(helper, /return true/);
});

test("Các thao tác quản trị có log yêu cầu trước khi gọi API hoặc thay đổi dữ liệu", async () => {
  const source = await read("src/app/admin/actions.ts");
  const checks = [
    ["adminUpdateUserStatusAction", "adminSetUserAdminAction", "`${operation}_requested`", "service.auth.admin.updateUserById"],
    ["adminSetUserAdminAction", "adminDeleteUserAction", "`${operation}_requested`", "service.from(\"platform_admins\")"],
    ["adminDeleteUserAction", "adminSendPasswordResetAction", "user_delete_requested", "service.auth.admin.deleteUser"],
    ["adminSendPasswordResetAction", "adminCreateSystemNotificationAction", "password_reset_requested", "service.auth.resetPasswordForEmail"],
    ["adminUpsertSettingAction", "adminDeleteSettingAction", "system_setting_update_requested", "service.from(\"system_settings\").upsert"],
    ["adminDeleteSettingAction", "adminRequestOwnPasswordResetAction", "system_setting_delete_requested", "service.from(\"system_settings\").delete"],
    ["adminSetWorkspaceArchivedAction", null, "workspace_archive_requested", "supabase.rpc("],
  ];

  for (const [name, nextName, requestAction, operation] of checks) {
    const body = actionBody(source, name, nextName);
    const requestIndex = body.indexOf(requestAction);
    const operationIndex = body.indexOf(operation);
    assert.ok(requestIndex >= 0, `${name} thiếu sự kiện yêu cầu ${requestAction}`);
    assert.ok(operationIndex > requestIndex, `${name} phải ghi log yêu cầu trước ${operation}`);
    assert.match(body, /if \(!\(await writeAdminLog\(/, `${name} phải dừng nếu không ghi được log yêu cầu`);
  }
});

test("Xóa tài khoản yêu cầu nhập XOA, chặn xóa Platform Admin và lưu UUID ngoài cột FK", async () => {
  const source = await read("src/app/admin/actions.ts");
  const body = actionBody(source, "adminDeleteUserAction", "adminSendPasswordResetAction");
  assert.match(body, /confirmation !== "XOA"/);
  assert.match(body, /service\.from\("platform_admins"\)/);
  assert.match(body, /if \(targetAdmin\) redirect\("\/admin\/users\?status=delete-admin"\)/);
  assert.match(body, /"user_delete_requested", targetId, auditDetail/);
  assert.match(body, /service\.auth\.admin\.deleteUser\(targetId\)/);
  assert.match(body, /"user_deleted", null, auditDetail/);
  assert.match(body, /target_user_id: targetId/);
});

test("Giao diện xóa có bước xác nhận riêng, yêu cầu nhập XOA và không xóa trực tiếp", async () => {
  const page = await read("src/app/admin/users/page.tsx");
  assert.match(page, /<details className=\{styles\.deleteDetails\}>/);
  assert.match(page, /name="confirmation" type="text"[^>]*pattern="XOA"[^>]*required/);
  assert.match(page, /action=\{adminDeleteUserAction\}/);
  assert.match(page, /Thu hồi quyền Admin trước khi xóa/);
  assert.match(page, /Xóa tài khoản vĩnh viễn/);
  const styles = await read("src/components/admin/admin.module.css");
  assert.match(styles, /\.deleteDetails/);
  assert.match(styles, /\.deleteConfirm/);
});


test("Các trang đích giải thích rõ audit-error và audit-warning", async () => {
  const settings = await read("src/app/admin/settings/page.tsx");
  const profile = await read("src/app/admin/profile/page.tsx");
  const workspaces = await read("src/app/admin/workspaces/page.tsx");
  for (const source of [settings, profile, workspaces]) {
    assert.match(source, /audit-error/);
    assert.match(source, /audit-warning/);
    assert.match(source, /Nhật ký yêu cầu/);
  }
});
