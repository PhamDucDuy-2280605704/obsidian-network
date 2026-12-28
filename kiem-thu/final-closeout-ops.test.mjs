import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanRpcCallsites } from "../scripts/rpc-callsite-audit.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFile(path.join(root, relative), "utf8");

test("Hosted migration 14 is represented by exactly one source filename", async () => {
  const directory = path.join(root, "supabase", "migrations");
  const names = (await readdir(directory)).filter((name) => name.endsWith(".sql"));
  assert.equal(names.length, 14);
  assert.ok(names.includes("20261228064651_account_deletion_atomic_claim.sql"));
  assert.equal(names.includes("20261227161500_account_deletion_atomic_claim.sql"), false);
  const accountTest = await read("kiem-thu/quy-trinh-xoa-tai-khoan.test.mjs");
  const entrypointTest = await read("kiem-thu/security-entrypoint-audit.test.mjs");
  assert.match(accountTest, /20261228064651_account_deletion_atomic_claim\.sql/);
  assert.match(entrypointTest, /20261228064651_account_deletion_atomic_claim\.sql/);
});

test("User Portal role verification runs through the server login API, not a browser RPC", async () => {
  const form = await read("src/components/auth/auth-form.tsx");
  const route = await read("src/app/api/auth/login/route.ts");
  assert.match(form, /fetch\("\/api\/auth\/login"/);
  assert.match(form, /credentials:\s*"same-origin"/);
  assert.doesNotMatch(form, /\.rpc\s*\(/);
  assert.match(route, /current_user_is_platform_admin/);
  assert.match(route, /email_not_confirmed/);
  assert.match(route, /platform_admin_portal_required/);
});

test("Admin archive and restore use explicit RPC names rather than dynamic dispatch", async () => {
  const actions = await read("src/app/admin/actions.ts");
  assert.match(actions, /supabase\.rpc\("admin_archive_workspace"/);
  assert.match(actions, /supabase\.rpc\("admin_restore_workspace"/);
  assert.doesNotMatch(actions, /\.rpc\(operation\s*===/);
});

test("release documentation and closeout record current Hosted counts and the verified permission run", async () => {
  const db = await read("docs/DATABASE-MIGRATIONS.md");
  const security = await read("docs/SECURITY.md");
  const quality = await read("docs/QUALITY-AND-ACCEPTANCE.md");
  const runbook = await read("docs/FINAL-CLOSEOUT-RUNBOOK.md");
  const hostedReview = await read("docs/HOSTED-READONLY-SECURITY-REVIEW.md");
  assert.match(db, /14\/14 source migrations khớp Hosted history/);
  assert.match(db, /20261228064651[\s\S]*account_deletion_atomic_claim/);
  assert.match(security, /40 public SECURITY DEFINER functions/);
  assert.match(security, /40\/40/);
  assert.match(quality, /18 PASS \/ 0 FAIL/);
  assert.match(quality, /313 PASS \/ 0 FAIL \/ 3 SKIP/);
  assert.match(runbook, /18 PASS \/ 0 FAIL/);
  assert.match(runbook, /Backup\/restore drill \| NOT RUN/);
  assert.match(hostedReview, /do not bulk-revoke/i);
});

test("the repository RPC inventory has no client, dynamic, unmatched, or caller-less authenticated RPCs", async () => {
  const report = await scanRpcCallsites(root);
  assert.equal(report.summary.clientCallsites, 0);
  assert.equal(report.summary.dynamicCallsites, 0);
  assert.equal(report.summary.unmatchedCallsites, 0);
  assert.equal(report.summary.callableWithoutSourceCaller, 0);
});
