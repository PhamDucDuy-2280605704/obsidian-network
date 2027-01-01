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

function sectionBetween(source, startHeading, endHeading) {
  const start = source.indexOf(startHeading);
  assert.ok(start >= 0, `missing section: ${startHeading}`);
  const end = endHeading ? source.indexOf(endHeading, start + startHeading.length) : source.length;
  assert.ok(end > start, `cannot locate end of section: ${startHeading}`);
  return source.slice(start, end);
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

test("Quality document separates current CI/deployment evidence from manual acceptance gates", async () => {
  const quality = await read("docs/QUALITY-AND-ACCEPTANCE.md");
  const current = sectionBetween(quality, "> **Current audit — 01/01/2027 (read-only):**", "<!-- CLOSEOUT-BATCH-07-2026-12-30 -->");
  assertContainsAll(current, [
    "GitHub `master` HEAD is `a47bcad40513b5d80b59688b70c0dd0e837da702`",
    "Quality #29 (`53060540955`): **SUCCESS**",
    "dpl_Gs8aRo4xcU5dQU3BACySGRgEQt48",
    "18/18",
    "346 total / 341 PASS / 0 FAIL / 5 SKIP",
    "Authenticated permission matrix: **18 PASS / 0 FAIL**",
    "22 pages x 5 widths",
    "PostgreSQL/pgTAP suites",
    "NOT RUN",
  ], "Current quality checkpoint");
  const normalizedCurrent = current.replace(/[ `*_]/g, "").replace(/\s+/g, " ");
  assert.match(normalizedCurrent, /SKIP.{0,160}PASS|PASS.{0,160}SKIP/i);
  assert.match(current, /authenticated CSP Report-Only observed \*\*0 violations\*\*/i);
  assert.match(current, /SKIP is not PASS/);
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
  assert.doesNotMatch(erd, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/, "ERD must not contain control characters.");
  assert.match(erd, /18\/18 migrations source đã áp dụng/);
  assert.match(erd, /account_deletion_requests\.user_id/);
  assert.match(erd, /workspace_projects\.created_by/);
  assert.match(erd, /workspace_projects\.updated_by/);
  assert.match(erd, /workspace_tasks\.archived_by/);
  assert.match(erd, /workspace_tasks\.created_by/);
  assert.match(erd, /workspace_tasks\.project_id, workspace_tasks\.workspace_id/);
  assert.match(erd, /workspace_tasks\.updated_by/);
});

test("Development standard prohibits unapproved Hosted mutations and destructive real-user testing", async () => {
  const standard = await read("docs/DEVELOPMENT-STANDARD.md");
  assert.match(standard, /không `db push`/i);
  assert.match(standard, /phê duyệt rõ ràng/i);
  assert.match(standard, /Disposable test account|disposable/i);
  assert.match(standard, /Không broadcast System Notification/);
  assert.match(standard, /Không commit\/push thay người dùng/);
});

test("Database documentation matches all currently applied Hosted migrations and keeps Local SQL tests opt-in", async () => {
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  const current = sectionBetween(db, "## 1. Trạng thái hiện tại — verified read-only 01/01/2027", "## 2. Migration inventory");
  assertContainsAll(current, [
    "18 migration source",
    "18 migration đã áp dụng",
    "18/18 version và tên migration",
    "20261231120000_projects_tasks_role_boundaries",
    "20261231234246_projects_tasks_and_account_deletion_fk_indexes",
    "Không còn migration source nào",
  ], "Hosted migration checkpoint");
  assert.doesNotMatch(current, /pending Hosted|đang chờ review\/approval/i);
  assert.match(db, /\|\s*`20261227063319`\s*\|\s*`system_notification_read_markers_server_managed`\s*\|/);
  assert.match(db, /\|\s*`20261230002850`\s*\|\s*`fix_account_deletion_claim_output_column_ambiguity`\s*\|[^\r\n]*đã áp dụng Hosted/);
  assert.match(db, /\|\s*`20261231120000`\s*\|\s*`projects_tasks_role_boundaries`\s*\|[^\r\n]*đã áp dụng Hosted/);
  assert.match(db, /\|\s*`20261231234246`\s*\|\s*`projects_tasks_and_account_deletion_fk_indexes`\s*\|/);
  assert.match(db, /`supabase\/migrations\/` là migration source duy nhất/);
  assert.match(db, /Không chạy trên Supabase Hosted/);
  const gitignore = await read(".gitignore");
  assert.match(gitignore, /node_modules/);
  assert.match(gitignore, /\.next/);
  assert.match(gitignore, /\.env\*/);
});


test("Security document records current catalog counts and preserves least-privilege review", async () => {
  const security = await read("docs/SECURITY.md");
  const current = sectionBetween(security, "## Supabase Hosted — verified read-only security review 01/01/2027", "Historical Hosted checkpoints bên dưới");
  assertContainsAll(current, [
    "18/18 source migrations",
    "18/18 public tables have RLS enabled",
    "49 public SECURITY DEFINER functions",
    "49/49 have `search_path = ''`",
    "**40** are executable by `authenticated`",
    "**0** by `anon`",
    "**8** by `service_role`",
    "40 authenticated-callable SECURITY DEFINER functions",
    "Leaked Password Protection disabled",
  ], "Current Supabase security checkpoint");
  assert.match(current, /do not bulk-revoke EXECUTE/i);
  assert.match(current, /run destructive acceptance tests/i);
});


test("Historical patch and checkpoint files are not the future project instructions", async () => {
  const standard = await read("docs/DEVELOPMENT-STANDARD.md");
  assert.match(standard, /Thứ tự nguồn sự thật/);
  assert.match(standard, /Không tái sử dụng dated handoff/);
  assert.match(standard, /Quy ước test — một nơi cho mỗi trách nhiệm/);
});

test("Security document records current Hosted grants and notification read-marker isolation", async () => {
  const security = await read("docs/SECURITY.md");
  const current = sectionBetween(security, "## Supabase Hosted — verified read-only security review 01/01/2027", "Historical Hosted checkpoints bên dưới");
  assert.match(current, /18\/18 source migrations/);
  assert.match(current, /18\/18 public tables have RLS enabled/);
  assert.match(current, /40 authenticated-callable SECURITY DEFINER functions/);
  assert.match(current, /do not bulk-revoke EXECUTE/i);
  assert.match(current, /no public table grants direct `INSERT`, `UPDATE` or `DELETE` to `authenticated`/);
  assert.match(current, /6 RLS-enabled tables without policies/);
  assert.match(current, /negative authorization tests/);
  const notificationDocs = await read("docs/NOTIFICATIONS.md");
  assert.match(notificationDocs, /20261227063319_system_notification_read_markers_server_managed/);
});

