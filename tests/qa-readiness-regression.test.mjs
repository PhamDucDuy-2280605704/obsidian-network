import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("ERD documents exactly the currently verified sixteen public tables", async () => {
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
    "workspace_notification_events",
    "notifications",
    "notification_preferences",
  ]) {
    assert.ok(erd.includes(`\`${table}\``), `ERD missing table ${table}`);
  }
  assert.doesNotMatch(erd, /ADMIN_AUDIT_LOGS|SECURITY_EVENTS/);
});

test("QA report distinguishes CI evidence, previous user-reported browser evidence and unrun tests", async () => {
  const report = await read("docs/QA-REPORT-2026-12-26.md");
  assert.match(report, /167 PASS/);
  assert.match(report, /2 SKIP/);
  assert.match(report, /18\/18 PASS/);
  assert.match(report, /chưa chạy|chưa được chạy/i);
  assert.match(report, /build/i);
  assert.match(report, /smoke/i);
});

test("Acceptance plan forbids unapproved Hosted data mutations and destructive real-user tests", async () => {
  const plan = await read("docs/QA-ACCEPTANCE-PLAN-2026-12-26.md");
  assert.match(plan, /phê duyệt rõ ràng/i);
  assert.match(plan, /tài khoản thử nghiệm/i);
  assert.match(plan, /không dùng tài khoản người dùng thật/i);
  assert.match(plan, /broadcast/i);
  assert.match(plan, /invitation/i);
  assert.match(plan, /account deletion/i);
});

test("Handoff preserves explicit no-merge, no-push, no-migration and no-deploy boundary", async () => {
  const handoff = await read("docs/HANDOFF-2026-12-26.md");
  assert.match(handoff, /không commit\/push\/merge/i);
  assert.match(handoff, /không apply migration/i);
  assert.match(handoff, /không deploy/i);
  assert.match(handoff, /d048a0dc49d15d10944eaf0110ef908f8fb32cc5/);
});
