import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");

test("Permission E2E uses existing Playwright dependency and refuses non-local app origins", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.ok(pkg.devDependencies?.playwright || pkg.dependencies?.playwright, "Playwright must already be installed by the project lockfile");
  const runner = await read("scripts/permission-matrix-e2e.mjs");
  assert.match(runner, /from "playwright"/);
  assert.match(runner, /baseUrl\.protocol !== "http:"/);
  assert.match(runner, /baseUrl\.hostname !== "localhost"/);
  assert.match(runner, /PROJECT_REF = "bgmyndhwlkglqrvfunsx"/);
});

test("Permission E2E confirmation flags default to NO and require explicit opt-in", async () => {
  const example = await read("E2E-PERMISSION-CONFIG.example");
  assert.match(example, /^E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=NO$/m);
  assert.match(example, /^E2E_CONFIRM_HOSTED_AUTH_SIGNIN=NO$/m);
  assert.doesNotMatch(example, /^E2E_CONFIRM_(?:DEDICATED_TEST_ACCOUNTS|HOSTED_AUTH_SIGNIN)=YES$/m);

  const runner = await read("scripts/permission-matrix-e2e.mjs");
  assert.match(runner, /required\(config, "E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS"\) !== "YES"/);
  assert.match(runner, /required\(config, "E2E_CONFIRM_HOSTED_AUTH_SIGNIN"\) !== "YES"/);
});

test("Permission E2E requires dedicated test accounts and never prints credentials", async () => {
  const runner = await read("scripts/permission-matrix-e2e.mjs");
  for (const key of ["E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS", "E2E_CONFIRM_HOSTED_AUTH_SIGNIN", "E2E_OWNER_PASSWORD", "E2E_MEMBER_PASSWORD", "E2E_VIEWER_PASSWORD", "E2E_ADMIN_PASSWORD"]) {
    assert.ok(runner.includes(key), `missing guard/config ${key}`);
  }
  assert.match(runner, /Bốn tài khoản Owner\/Member\/Viewer\/Admin phải là bốn tài khoản test riêng biệt/);
  assert.doesNotMatch(runner, /console\.(?:log|info|table)\([^\n]*(?:password|credential|config)/i);
});

test("Permission E2E asserts separate User/Admin cookies and cross-portal denial", async () => {
  const runner = await read("scripts/permission-matrix-e2e.mjs");
  assert.match(runner, /obsidian-user-auth-token/);
  assert.match(runner, /obsidian-admin-auth-token/);
  assert.match(runner, /Member credentials bị từ chối tại Admin login API/);
  assert.match(runner, /Platform Admin credentials bị từ chối tại User login API/);
  assert.match(runner, /status\(\), 403/);
});

test("Permission E2E is read-only for Workspace and notification domain data", async () => {
  const runner = await read("scripts/permission-matrix-e2e.mjs");
  for (const forbidden of ["create_workspace", "archive_workspace", "restore_workspace", "create_workspace_invitation", "accept_workspace_invitation", "mark_my_system_notification_read", "updateNotificationPreferencesAction", "requestAccountDeletionAction"]) {
    assert.equal(runner.includes(forbidden), false, `runner must not invoke ${forbidden}`);
  }
  assert.match(runner, /\/admin\/workspaces\?q=/);
  assert.doesNotMatch(runner, /page\.goto\(`\$\{origin\}\/admin\/workspaces\/\$\{(?:workspaceId|foreignWorkspaceId)\}/);
});

test("Runbook explains Hosted Auth side effects and does not call Admin workspace detail read-only", async () => {
  const docs = await read("docs/BROWSER-PERMISSION-E2E.md");
  assert.match(docs, /Auth sign-in metadata/);
  assert.match(docs, /không mở `\/admin\/workspaces\/\[workspaceId\]`/i);
  assert.match(docs, /Không tạo, xóa, archive, restore hoặc sửa Workspace/);
  assert.match(docs, /không phải pgTAP/);
});

test("Permission E2E checks structural accessibility at every responsive viewport", async () => {
  const runner = (await read("scripts/permission-matrix-e2e.mjs")).replace(/\r\n/g, "\n");
  const auditStart = runner.indexOf("async function auditResponsiveAccessibility");
  const auditEnd = runner.indexOf("\nconst uiAudits", auditStart);
  assert.ok(auditStart >= 0 && auditEnd > auditStart, "responsive accessibility audit function must exist");

  const audit = runner.slice(auditStart, auditEnd);
  const loopStart = audit.indexOf("for (const width of UI_VIEWPORTS)");
  const loopEnd = audit.indexOf("\n    }\n\n    uiAudits.push", loopStart);
  const resize = audit.indexOf("await page.setViewportSize({ width", loopStart);
  const semantics = audit.indexOf("const semantics = await page.evaluate", loopStart);
  const mainAssertion = audit.indexOf("assert.equal(semantics.mainCount, 1", semantics);
  const headingAssertion = audit.indexOf("assert.equal(semantics.h1Count, 1", semantics);
  const namesAssertion = audit.indexOf("assert.deepEqual(semantics.missingNames, []", semantics);
  const imageAssertion = audit.indexOf("assert.equal(semantics.imagesWithoutAlt, 0", semantics);

  assert.ok(loopStart >= 0 && loopEnd > loopStart, "viewport loop must exist");
  assert.ok(resize > loopStart, "each iteration must set its viewport");
  assert.ok(semantics > resize && semantics < loopEnd, "semantic scan must run inside each viewport iteration");
  for (const assertion of [mainAssertion, headingAssertion, namesAssertion, imageAssertion]) {
    assert.ok(assertion > semantics && assertion < loopEnd, "all structural accessibility assertions must run inside each viewport iteration");
  }
});
test("Permission E2E audits the account-deletion status page and Admin profile without submitting mutations", async () => {
  const runner = (await read("scripts/permission-matrix-e2e.mjs")).replace(/\r\n/g, "\n");
  const userRoutes = runner.match(/for \(const route of \[([\s\S]*?)\]\) \{\s*const response = await page\.goto/);
  const adminRoutes = runner.match(/for \(const route of \[([\s\S]*?)\]\) \{\s*const response = await adminPage\.goto/);

  assert.ok(userRoutes, "User Portal read-only route loop must exist");
  assert.ok(adminRoutes, "Admin Portal read-only route loop must exist");
  assert.ok(userRoutes[1].includes('"/account/deletion-request"'), "Account deletion status page must be opened for GET-only browser audit");
  assert.ok(adminRoutes[1].includes('"/admin/profile"'), "Admin profile must be included in the authenticated browser audit");
  assert.match(runner, /await auditResponsiveAccessibility\(page, `User Portal \$\{route\}`\)/);
  assert.match(runner, /await auditResponsiveAccessibility\(adminPage, `Admin \$\{route\}`\)/);
  const runbook = await read("docs/BROWSER-PERMISSION-E2E.md");
  assert.match(runbook, /GET để kiểm tra trạng thái; không submit form, gửi email hay tạo yêu cầu xóa/);
  assert.doesNotMatch(runner, /requestAccountDeletionAction|adminRequestOwnPasswordResetAction/);
  assert.doesNotMatch(runner, /\.submit\(\)|form\.submit/i);
});