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
