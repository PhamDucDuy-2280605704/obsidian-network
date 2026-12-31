import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function assertContainsAll(source, phrases, label) {
  for (const phrase of phrases) {
    assert.ok(source.includes(phrase), `${label}: missing ${phrase}`);
  }
}

test("README points to the canonical project documents only", async () => {
  const readme = await read("README.md");
  assert.match(readme, /DEVELOPMENT-STANDARD\.md/);
  assert.match(readme, /QUALITY-AND-ACCEPTANCE\.md/);
  assert.match(readme, /WORKSPACES\.md/);
  assert.match(readme, /NOTIFICATIONS\.md/);
  assert.doesNotMatch(readme, /HANDOFF-2026|QA-REPORT-2026|PATCH-README|PROJECT-TREE/);

  for (const match of readme.matchAll(/`(docs\/[A-Za-z0-9_.-]+\.md)`/g)) {
    await read(match[1]);
  }
});

test("Quality document distinguishes current user-confirmed Production acceptance from manual gates", async () => {
  const quality = await read("docs/QUALITY-AND-ACCEPTANCE.md");
  assertContainsAll(quality, [
    "HEAD `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`",
    "Quality #19 (`52067695337`): **SUCCESS**",
    "dpl_HVXFwHbaowgXfdsNzZNjaBfgcQxn",
    "217 tổng / 214 PASS / 0 FAIL / 3 SKIP",
    "13/13",
    "PRODUCTION HTTP ACCEPTANCE PASSED",
    "BROWSER ACCEPTANCE PASSED for public pages and tested viewports",
    "24/24 PASS",
    "CSP Report-Only browser events:",
    "authenticated Workspace/Admin",
    "NOT RUN",
    "SKIP không được tính là PASS",
  ], "Quality and acceptance");
  assert.match(quality, /không phải toàn bộ Workspace\/Admin authenticated screens/i);
  assert.match(quality, /Backup\/restore drill/);
});

test("Product scope contains the six approved modules and explicitly excludes out-of-scope features", async () => {
  const scope = await read("docs/PRODUCT-SCOPE.md");
  for (const moduleName of [
    "Public Home",
    "Tài khoản và Xác thực",
    "Dashboard",
    "Workspace Management",
    "In-app Notifications",
    "Platform Admin",
  ]) assert.ok(scope.includes(moduleName), `Missing module ${moduleName}`);
  assert.match(scope, /Ngoài phạm vi hiện tại/);
  assert.match(scope, /Không triển khai chat\/DM/);
});

test("ERD documents exactly the currently verified eighteen public tables", async () => {
  const erd = await read("docs/ERD.md");
  for (const table of [
    "profiles",
    "account_deletion_requests",
    "account_deletion_confirmations",
    "platform_admins",
    "platform_admin_access_logs",
    "platform_admin_action_logs",
    "system_settings",
    "system_notifications",
    "system_notification_reads",
    "workspaces",
    "workspace_members",
    "workspace_invitations",
    "workspace_audit_logs",
    "workspace_projects",
    "workspace_tasks",
    "workspace_notification_events",
    "notifications",
    "notification_preferences",
  ]) assert.ok(erd.includes(`\`${table}\``), `ERD missing table ${table}`);
  assert.doesNotMatch(erd, /ADMIN_AUDIT_LOGS|SECURITY_EVENTS/);
});

test("Development standard prohibits unapproved Hosted mutations and destructive real-user testing", async () => {
  const standard = await read("docs/DEVELOPMENT-STANDARD.md");
  assert.match(standard, /không `db push`/i);
  assert.match(standard, /phê duyệt rõ ràng/i);
  assert.match(standard, /Disposable test account|disposable/i);
  assert.match(standard, /Không broadcast System Notification/);
  assert.match(standard, /Không commit\/push thay người dùng/);
});

test("Database documentation matches the verified Hosted migration history and keeps Local SQL tests opt-in", async () => {
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  assert.match(db, /15\/15 source migrations khớp Hosted history/);
  assert.match(db, /\|\s*`20261227063319`\s*\|\s*`system_notification_read_markers_server_managed`\s*\|/);
  assert.match(db, /Hai migration source đang chờ review\/approval/);
  assert.doesNotMatch(db, /12\/13 source migrations|PENDING \/ NOT APPLIED/);
  assert.match(db, /`supabase\/migrations\/` là migration source duy nhất/);
  assert.match(db, /Không chạy trên Supabase Hosted/);
  const gitignore = await read(".gitignore");
  assert.match(gitignore, /node_modules/);
  assert.match(gitignore, /\.next/);
  assert.match(gitignore, /\.env\*/);
});

test("Security document records least-privilege findings without recommending bulk revoke", async () => {
  const security = await read("docs/SECURITY.md");
  assert.match(security, /48\/48/);
  assert.match(security, /EXECUTE cho `anon`[\s\S]*?0/);
  assert.match(security, /Không bulk-revoke/);
  assert.match(security, /Không có DDL, DML/);
});

test("Historical patch and checkpoint files are not the future project instructions", async () => {
  const standard = await read("docs/DEVELOPMENT-STANDARD.md");
  assert.match(standard, /Thứ tự nguồn sự thật/);
  assert.match(standard, /Không tái sử dụng dated handoff/);
  assert.match(standard, /Quy ước test — một nơi cho mỗi trách nhiệm/);
});

test("Security document records current Hosted grants and read-marker isolation", async () => {
  const security = await read("docs/SECURITY.md");
  assert.match(security, /15\/15/);
  assert.match(security, /48 public SECURITY DEFINER functions/);
  assert.match(security, /48\/48/);
  assert.match(security, /EXECUTE cho `anon`[\s\S]*?0/);
  assert.match(security, /authenticated chỉ có SELECT/);
  assert.match(security, /6 RLS-enabled tables without policies/);
  assert.match(security, /0 bảng có browser INSERT\/UPDATE\/DELETE/);
  assert.match(security, /Leaked Password Protection disabled/);
  assert.match(security, /negative authorization tests/);
  const notificationDocs = await read("docs/NOTIFICATIONS.md");
  assert.match(notificationDocs, /20261227063319_system_notification_read_markers_server_managed/);
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  assert.match(db, /15\/15 source migrations khớp Hosted history/);
});
