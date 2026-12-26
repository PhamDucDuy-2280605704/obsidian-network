import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function actionBody(source, name, nextName) {
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `thiếu action ${name}`);
  const end = nextName ? source.indexOf(`export async function ${nextName}(`, start + 1) : source.length;
  assert.ok(end > start, `không xác định được phần thân ${name}`);
  return source.slice(start, end);
}

test("Admin lock/unlock và grant/revoke yêu cầu mã xác nhận ở Server Action", async () => {
  const source = await read("src/app/admin/actions.ts");
  const statusAction = actionBody(source, "adminUpdateUserStatusAction", "adminSetUserAdminAction");
  assert.match(statusAction, /status === "locked" \? "KHOA" : "MO_KHOA"/);
  assert.match(statusAction, /confirmation !== expectedConfirmation/);
  assert.ok(statusAction.indexOf("confirmation !== expectedConfirmation") < statusAction.indexOf("writeAdminLog("));

  const roleAction = actionBody(source, "adminSetUserAdminAction", "adminDeleteUserAction");
  assert.match(roleAction, /\["yes", "no"\]\.includes\(makeAdminInput\)/);
  assert.match(roleAction, /makeAdmin \? "CAP_ADMIN" : "THU_HOI_ADMIN"/);
  assert.match(roleAction, /confirmation !== expectedConfirmation/);
  assert.ok(roleAction.indexOf("confirmation !== expectedConfirmation") < roleAction.indexOf("writeAdminLog("));
});

test("Password reset lấy email từ Auth bằng target_user_id, không tin email do browser gửi", async () => {
  const source = await read("src/app/admin/actions.ts");
  const action = actionBody(source, "adminSendPasswordResetAction", "adminCreateSystemNotificationAction");
  assert.match(action, /formData\.get\("target_user_id"\)/);
  assert.match(action, /service\.auth\.admin\.getUserById\(targetId\)/);
  assert.match(action, /service\.auth\.resetPasswordForEmail\(email/);
  assert.match(action, /"password_reset_requested", targetId, auditDetail/);
  assert.doesNotMatch(action, /formData\.get\("email"\)/);

  const page = await read("src/app/admin/users/page.tsx");
  assert.match(page, /name="target_user_id" value=\{item\.id\} \/>\s*<button type="submit" className=\{styles\.actionButton\}>Gửi reset mật khẩu/);
  assert.doesNotMatch(page, /name="email" value=\{item\.email/);
});

test("Xóa system notification yêu cầu nhập XOA ở Server Action và giao diện", async () => {
  const source = await read("src/app/admin/actions.ts");
  const action = actionBody(source, "adminDeleteSystemNotificationAction", "adminUpsertSettingAction");
  assert.match(action, /confirmation !== "XOA"/);
  assert.ok(action.indexOf("confirmation !== \"XOA\"") < action.indexOf("admin_delete_system_notification"));

  const page = await read("src/app/admin/notifications/page.tsx");
  assert.match(page, /confirm-required/);
  assert.match(page, /name="confirmation" type="text"[^>]*pattern="XOA"[^>]*required/);
});

test("Xóa system setting yêu cầu nhập XOA trước khi ghi audit hoặc xóa", async () => {
  const source = await read("src/app/admin/actions.ts");
  const action = actionBody(source, "adminDeleteSettingAction", "adminRequestOwnPasswordResetAction");
  assert.match(action, /confirmation !== "XOA"/);
  assert.ok(action.indexOf("confirmation !== \"XOA\"") < action.indexOf("system_setting_delete_requested"));
  assert.match(action, /service\.from\("system_settings"\)\.delete\(\)/);

  const page = await read("src/app/admin/settings/page.tsx");
  assert.match(page, /<details className=\{styles\.deleteDetails\}>/);
  assert.match(page, /name="confirmation" type="text"[^>]*pattern="XOA"[^>]*required/);
  assert.match(page, /Xác nhận xóa cấu hình/);
});

test("Admin grant/revoke và lock/unlock có xác nhận hiển thị rõ ở giao diện", async () => {
  const page = await read("src/app/admin/users/page.tsx");
  assert.match(page, /name="confirmation" type="text"[^>]*pattern=\{locked \? "MO_KHOA" : "KHOA"\}[^>]*required/);
  assert.match(page, /name="confirmation" type="text"[^>]*pattern=\{isAdmin \? "THU_HOI_ADMIN" : "CAP_ADMIN"\}[^>]*required/);
  assert.match(page, /CAP_ADMIN/);
  assert.match(page, /THU_HOI_ADMIN/);
  assert.match(page, /status-confirm-required/);
  assert.match(page, /role-confirm-required/);
});

test("Admin error states announce errors as alerts rather than success status", async () => {
  const users = await read("src/app/admin/users/page.tsx");
  const settings = await read("src/app/admin/settings/page.tsx");
  const notifications = await read("src/app/admin/notifications/page.tsx");
  const picker = await read("src/components/admin/notification-recipient-picker.tsx");
  assert.match(users, /role=\{statusSucceeded \? "status" : "alert"\}/);
  assert.match(settings, /role=\{statusSucceeded \? "status" : "alert"\}/);
  assert.match(notifications, /role=\{status\.tone === "error" \? "alert" : "status"\}/);
  assert.match(picker, /role="alert"/);
});
