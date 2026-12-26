import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

function assertContainsAll(source, phrases, label) {
  for (const phrase of phrases) {
    assert.ok(source.includes(phrase), `${label}: missing acceptance case: ${phrase}`);
  }
}

test("Invitation security suite covers wrong identity, expiry, replay, revoke and resend-token rotation", async () => {
  const sql = await read("supabase/tests/workspace_invitations.test.sql");
  const regression = await read("tests/workspace-notifications-acceptance.test.mjs");
  const actions = await read("src/app/actions/workspaces.ts");

  assertContainsAll(sql, [
    "Only a 64-character SHA-256 token hash is stored",
    "Wrong-email user cannot accept the invitation",
    "Unverified email cannot accept an invitation",
    "Expired pending invitation cannot be accepted",
    "An accepted token cannot be replayed",
    "Revoked invitation token cannot be accepted",
    "Revoked invitation cannot create a membership",
    "Pre-resend invitation token cannot be accepted",
    "The rotated invitation token can still be accepted",
    "Only the rotated invitation token creates the invited membership",
  ], "Invitation SQL regression");

  assertContainsAll(regression, [
    "Revoked invitation token cannot be accepted",
    "Pre-resend invitation token cannot be accepted",
    "The rotated invitation token can still be accepted",
    "Only the rotated invitation token creates the invited membership",
  ], "Invitation source regression");

  assert.match(actions, /randomBytes\(32\)/);
  assert.match(actions, /createHash\("sha256"\)/);
  assert.match(actions, /resend_workspace_invitation/);
  assert.match(actions, /revoke_workspace_invitation/);
  assert.match(actions, /accept_workspace_invitation/);
  assert.match(actions, /!user\.email_confirmed_at\s*\|\|\s*!user\.email/);
});

test("Workspace core suite protects tenant boundaries, single-owner invariant and audit atomicity", async () => {
  const sql = await read("supabase/tests/workspace_core.test.sql");
  assertContainsAll(sql, [
    "transfer_workspace_owner",
    "remove_workspace_member",
    "archive_workspace",
    "restore_workspace",
    "Owner B cannot mutate Workspace A",
    "Workspace A has exactly one owner after transfer",
    "Deferred trigger rejects a Workspace with no owner",
    "Workspace mutation fails when its audit insert fails",
    "Workspace details roll back when audit insertion fails",
    "ROLLBACK;",
  ], "Workspace core SQL regression");
});

test("System-notification tests cover broadcast/direct isolation, read markers and atomic audit", async () => {
  const sql = await read("supabase/tests/admin_system_notification_audit_atomic.test.sql");
  const sourceTest = await read("tests/admin-notifications.test.mjs");
  assertContainsAll(sql, [
    "Direct recipient sees exactly one targeted notice plus the broadcast",
    "Unrelated user sees only the broadcast notification",
    "Unrelated user cannot see the targeted notification",
    "Unrelated user cannot mark another user targeted notification as read",
    "read markers cascade when the notification is deleted",
    "ROLLBACK;",
  ], "System-notification SQL regression");
  assert.match(sourceTest, /admin_create_system_notification/);
  assert.match(sourceTest, /admin_delete_system_notification/);
  assert.match(sourceTest, /requireAdminService/);
});

test("Account-deletion suite keeps identity-bound request, explicit confirmation and server-only finalization", async () => {
  const flow = await read("tests/account-deletion-flow.test.mjs");
  const finalization = await read("tests/account-deletion-finalization.test.mjs");
  const sql = await read("supabase/tests/account_deletion_finalization.test.sql");
  assert.match(flow, /currently authenticated user/);
  assert.match(flow, /confirmation token is one-use and rejected when expired/);
  assert.match(flow, /opening the confirmation page only renders an explicit POST confirmation form/);
  assert.match(flow, /successful Auth deletion finalizes the retained request through the server-only RPC/);
  assert.match(finalization, /service-role-only/);
  assert.match(finalization, /idempotence/);
  assert.match(sql, /ROLLBACK;/);
  assert.match(sql, /complete_account_deletion_request/);
});

test("Accessibility and CSP source checks are present without claiming full browser acceptance", async () => {
  const accessibility = await read("tests/accessibility-and-csp.test.mjs");
  const releaseDoc = await read("docs/FINAL-RELEASE-READINESS-2026-12-27.md");
  assert.match(accessibility, /global skip link points to a focusable main landmark/);
  assert.match(accessibility, /every TSX main landmark has the shared skip target/);
  assert.match(accessibility, /CSP is installed in report-only mode/);
  assert.match(releaseDoc, /Responsive and keyboard accessibility across all routes\s+\|\s+\*\*NOT RUN\*\*/);
  assert.match(releaseDoc, /CSP Report-Only browser review\s+\|\s+\*\*NOT RUN\*\*/);
});

test("PostgreSQL integration runners remain opt-in and are not silently reported as PASS", async () => {
  const invitationRunner = await read("tests/workspace-invitations-sql.test.mjs");
  const adminRunner = await read("tests/admin-notifications-sql.test.mjs");
  const releaseDoc = await read("docs/FINAL-RELEASE-READINESS-2026-12-27.md");
  for (const runner of [invitationRunner, adminRunner]) {
    assert.match(runner, /OBSIDIAN_PG_TEST_LOCAL/);
    assert.match(runner, /skip:/);
  }
  assert.match(releaseDoc, /PostgreSQL\/pgTAP integration tests\s+\|\s+\*\*NOT RUN\*\*/);
  assert.match(releaseDoc, /SKIP is not PASS/);
});
