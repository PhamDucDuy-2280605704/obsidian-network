import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function assertRollbackSuite(sql, label) {
  assert.match(sql, /^\s*(?:--[^\r\n]*\r?\n\s*)*BEGIN\s*;/i, `${label}: phải bắt đầu transaction`);
  assert.match(sql, /ROLLBACK\s*;\s*$/i, `${label}: phải kết thúc bằng ROLLBACK`);
  assert.doesNotMatch(sql, /^\s*COMMIT\s*;/im, `${label}: không được COMMIT fixture`);
}

test("Workspace schema giữ đúng ba role và exactly-one-owner invariant", async () => {
  const migration = await read("supabase/migrations/20261123163755_workspace_core.sql");
  const sqlTests = await read("supabase/tests/workspace_core.test.sql");

  assert.match(migration, /role\s+IN\s*\('owner',\s*'member',\s*'viewer'\)/i);
  assert.match(migration, /CREATE UNIQUE INDEX\s+workspace_members_one_owner_per_workspace_idx/i);
  assert.match(migration, /WHERE role\s*=\s*'owner'/i);
  assert.match(migration, /CREATE CONSTRAINT TRIGGER\s+workspace_members_owner_invariant/i);
  assert.match(migration, /Workspace must have exactly one owner/i);
  assert.match(sqlTests, /Owner A sees only Workspace A/);
  assert.match(sqlTests, /Owner A cannot read Workspace B membership rows/);
  assert.match(sqlTests, /Viewer/i);
  assertRollbackSuite(sqlTests, "workspace_core");
});

test("Invitation RPC giữ owner scope, role whitelist, token hash, expiry và replay guards", async () => {
  const migration = await read("supabase/migrations/20261124162332_workspace_invitations.sql");
  const sqlTests = await read("supabase/tests/workspace_invitations.test.sql");

  assert.match(migration, /role IN \('member', 'viewer'\)/);
  assert.match(migration, /token_hash ~ '\^\[0-9a-f\]\{64\}\$'/);
  assert.match(migration, /interval '7 days'/);
  assert.match(migration, /v_actor_role IS DISTINCT FROM 'owner'/);
  assert.match(sqlTests, /Member cannot create an invitation/);
  assert.match(sqlTests, /Member cannot revoke an invitation/);
  assert.match(sqlTests, /Wrong-email user cannot accept the invitation/);
  assert.match(sqlTests, /Unverified email cannot accept an invitation/);
  assert.match(sqlTests, /An accepted token cannot be replayed/);
  assertRollbackSuite(sqlTests, "workspace_invitations");
});

test("Platform Admin read scope vẫn tách khỏi Workspace-owner mutation", async () => {
  const migration = await read("supabase/migrations/20261125130000_in_app_notifications.sql");
  const adminTests = await read("supabase/tests/platform_admin_rls.sql");
  const matrix = await read("docs/RBAC-MATRIX.md");

  assert.match(migration, /CREATE OR REPLACE FUNCTION private\.can_read_workspace/);
  assert.match(migration, /CREATE POLICY workspaces_select_for_members/);
  assert.match(adminTests, /K4 Platform Admin đọc được mọi Workspace qua RLS/);
  assert.match(adminTests, /RPC ghi bị từ chối cho admin không phải Owner/);
  assert.match(adminTests, /J4 không xóa Platform Admin cuối cùng/);
  assert.match(matrix, /Admin Portal \(trusted Admin action\)/);
  assert.match(matrix, /không biến Platform Admin thành Owner/);
  assertRollbackSuite(adminTests, "platform_admin_rls");
});

test("User/Admin portal sessions và notification inbox vẫn được scope riêng", async () => {
  const session = await read("src/lib/supabase/session.ts");
  const portalTests = await read("kiem-thu/tach-cong-nguoi-dung-quan-tri.test.mjs");
  const notificationMigration = await read("supabase/migrations/20261125130000_in_app_notifications.sql");
  const notificationTests = await read("supabase/tests/workspace_notifications.test.sql");

  assert.match(session, /USER_AUTH_COOKIE\s*=\s*"obsidian-user-auth-token"/);
  assert.match(session, /ADMIN_AUTH_COOKIE\s*=\s*"obsidian-admin-auth-token"/);
  assert.match(portalTests, /User và Admin dùng hai tên cookie độc lập/);
  assert.match(notificationMigration, /CREATE POLICY notifications_select_own/);
  assert.match(notificationMigration, /CREATE POLICY notification_preferences_select_own/);
  assert.match(notificationMigration, /auth\.uid\(\)/);
  assert.match(notificationTests, /notification_preferences/);
  assertRollbackSuite(notificationTests, "workspace_notifications");
});

test("Account deletion remains explicit self-service; finalizer is service-role-only", async () => {
  const route = await read("src/app/confirm-deletion/page.tsx");
  const migration = await read("supabase/migrations/20261224124408_account_deletion_finalization.sql");
  const sqlTests = await read("supabase/tests/account_deletion_finalization.test.sql");
  const matrix = await read("docs/RBAC-MATRIX.md");

  assert.match(route, /Chỉ POST mới đổi trạng thái/);
  assert.match(route, /auth\.admin\.deleteUser\(request\.user_id\)/);
  assert.match(route, /complete_account_deletion_request/);
  assert.match(route, /status=ok-untracked/);
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /SET search_path = ''/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.complete_account_deletion_request\(uuid\)\s+TO service_role/);
  assert.match(sqlTests, /idempotent/);
  assert.match(matrix, /không phải Admin review queue/i);
  assert.match(matrix, /không có màn hình review\/approve\/reject account deletion/i);
  assert.doesNotMatch(matrix, /Chỉ Platform Admin được phép review\/approve\/reject/);
  assertRollbackSuite(sqlTests, "account_deletion_finalization");
});
