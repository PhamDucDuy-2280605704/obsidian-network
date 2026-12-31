import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  buildSecurityEntrypointReport,
  classifyRouteHandler,
  classifyServerAction,
  extractFunctionBodies,
} from "../scripts/security-entrypoint-audit.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFile(path.join(root, relative), "utf8");

async function walk(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full, relative));
    else if (entry.name === "route.ts") files.push(relative.replaceAll("\\", "/"));
  }
  return files.sort();
}

test("function extractor ignores braces inside strings and comments", () => {
  const source = `export async function action(input: FormData) {
    const text = "} not a block";
    /* { ignored } */
    const template = \`not a block: }\`;
    if (input) { return true; }
  }`;
  const functions = extractFunctionBodies(source);
  assert.equal(functions.length, 1);
  assert.equal(functions[0].name, "action");
  assert.match(functions[0].body, /return true/);
});

test("account Server Actions use the authenticated User Portal guard and session binding", async () => {
  const source = await read("src/app/actions/account.ts");
  assert.match(source.slice(0, 100), /^\s*["']use server["']/);
  const actions = extractFunctionBodies(source);
  assert.deepEqual(actions.map((item) => item.name), ["signOutAction", "updateProfileAction", "requestAccountDeletionAction"]);
  for (const action of actions) {
    assert.equal(classifyServerAction("src/app/actions/account.ts", action.name, action.body), "user-guarded");
    assert.match(action.body, /requireCurrentUser\s*\(/, `${action.name} must authenticate the current user`);
    assert.match(action.body, /expected_user_id/, `${action.name} must bind the submitted form to the current session`);
  }
});

test("notification Server Actions authenticate users and validate recipient-owned read operations", async () => {
  const source = await read("src/app/actions/notifications.ts");
  const actions = extractFunctionBodies(source);
  assert.equal(actions.length, 4);
  for (const action of actions) {
    assert.equal(classifyServerAction("src/app/actions/notifications.ts", action.name, action.body), "user-guarded");
    assert.match(action.body, /requireUser\s*\(/);
    assert.match(action.body, /expectedUser\s*\(/);
  }
  assert.match(source, /mark_my_system_notification_read/);
  assert.match(source, /UUID_PATTERN\.test\(notificationId\)/);
});

test("all Workspace Server Actions authenticate and bind forms to the current user", async () => {
  const source = await read("src/app/actions/workspaces.ts");
  const actions = extractFunctionBodies(source);
  assert.equal(actions.length, 12);
  for (const action of actions) {
    assert.equal(classifyServerAction("src/app/actions/workspaces.ts", action.name, action.body), "user-guarded", action.name);
    assert.match(action.body, /requireCurrentUser\s*\(/, action.name);
    assert.match(action.body, /requireExpectedUser\s*\(/, action.name);
  }
  const invitationAcceptance = actions.find((item) => item.name === "acceptWorkspaceInvitationAction");
  assert.ok(invitationAcceptance);
  assert.match(invitationAcceptance.body, /accept_workspace_invitation/);
});

test("Admin Server Actions require Platform Admin; sign-out has an explicit manual guard", async () => {
  const source = await read("src/app/admin/actions.ts");
  const actions = extractFunctionBodies(source);
  assert.equal(actions.length, 11);
  for (const action of actions) {
    const classification = classifyServerAction("src/app/admin/actions.ts", action.name, action.body);
    if (action.name === "adminSignOutAction") {
      assert.equal(classification, "manual-admin-guard");
      assert.match(action.body, /auth\.getUser\s*\(/);
      assert.match(action.body, /expected_admin_id/);
      assert.match(action.body, /current_user_is_platform_admin/);
    } else {
      assert.equal(classification, "admin-guarded", action.name);
      assert.match(action.body, /requireAdmin\s*\(/, action.name);
    }
  }
});

test("Admin notification Server Actions use a helper that checks Admin session and role", async () => {
  const source = await read("src/app/admin/notifications/actions.ts");
  const actions = extractFunctionBodies(source);
  assert.equal(actions.length, 2);
  assert.match(source, /async function requireAdminService\s*\(/);
  assert.match(source, /createSupabaseAdminServerClient\s*\(/);
  assert.match(source, /supabase\.auth\.getUser\s*\(/);
  assert.match(source, /current_user_is_platform_admin/);
  assert.match(source, /createSupabaseServiceRoleClient\s*\(/);
  for (const action of actions) {
    assert.equal(classifyServerAction("src/app/admin/notifications/actions.ts", action.name, action.body), "admin-guarded");
    assert.match(action.body, /requireAdminService\s*\(/, action.name);
  }
});

test("account deletion confirmation is a single-use expiring token action, not an unguarded session action", async () => {
  const source = await read("src/app/confirm-deletion/page.tsx");
  const actions = extractFunctionBodies(source, /async\s+function\s+(confirmAction)\s*\(/g);
  assert.equal(actions.length, 1);
  assert.match(actions[0].body, /^\s*["']use server["'];/);
  assert.equal(classifyServerAction("src/app/confirm-deletion/page.tsx", "confirmAction", actions[0].body), "one-time-token");
  assert.match(actions[0].body, /hashToken\(token\)/);
  assert.match(actions[0].body, /rpc\(["']claim_account_deletion_request["']/);
  assert.match(actions[0].body, /p_token_hash:\s*hashToken\(token\)/);
  assert.match(actions[0].body, /retry_account_deletion_claim/);
  assert.match(actions[0].body, /auth\.admin\.deleteUser\(/);
  assert.match(actions[0].body, /complete_account_deletion_request/);
  const atomicClaimMigration = await read("supabase/migrations/20261228064651_account_deletion_atomic_claim.sql");
  assert.match(atomicClaimMigration, /AND c\.confirmed_at IS NULL/);
  assert.match(atomicClaimMigration, /v_expires_at <= v_now/);
  assert.match(atomicClaimMigration, /AND r\.status = 'requested'/);
  assert.match(atomicClaimMigration, /FOR UPDATE OF r, c/);
  assert.match(source, /<form[^>]*action=\{confirmAction\}/);
});

test("all current Route Handlers are inventoried and auth endpoints retain portal-specific checks", async () => {
  const expected = [
    "api/admin/auth/login/route.ts",
    "api/admin/auth/logout/route.ts",
    "api/admin/auth/me/route.ts",
    "api/auth/login/route.ts",
    "api/auth/logout/route.ts",
    "api/auth/me/route.ts",
    "api/security/csp-report/route.ts",
    "auth/callback/route.ts",
    "auth/confirm/route.ts",
  ];
  const actual = await walk(path.join(root, "src", "app"));
  assert.deepEqual(actual, expected);
  for (const relative of expected) {
    const source = await read(`src/app/${relative}`);
    const methods = extractFunctionBodies(source, /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s*\(/g);
    assert.ok(methods.length > 0, `${relative} must export at least one HTTP method`);
    assert.match(source, /no-store/i, `${relative} must mark auth-related responses as non-cacheable`);
    for (const method of methods) {
      const classification = classifyRouteHandler(`src/app/${relative}`, method.body);
      assert.notEqual(classification, "review", `${relative} ${method.name} needs explicit review`);
    }
  }
});

test("Route Handler classifications distinguish sessions, credential exchange and callback validation", () => {
  assert.equal(classifyRouteHandler.length, 2, "classifier accepts only the file path and handler body");
  assert.equal(classifyRouteHandler("src/app/api/admin/auth/me/route.ts", "const result = await requireAdmin();"), "admin-session");
  assert.equal(classifyRouteHandler("src/app/api/auth/me/route.ts", "const result = await requireUser();"), "user-session");
  assert.equal(classifyRouteHandler("src/app/api/auth/login/route.ts", "await supabase.auth.signInWithPassword({ email, password }); await supabase.rpc(\"current_user_is_platform_admin\");"), "credential-and-portal-check");
  assert.equal(classifyRouteHandler("src/app/api/auth/logout/route.ts", "await supabase.auth.signOut({ scope: \"local\" });"), "portal-local-logout");
  assert.equal(classifyRouteHandler("src/app/auth/callback/route.ts", "await supabase.auth.exchangeCodeForSession(code);"), "auth-code-callback");
  assert.equal(classifyRouteHandler("src/app/auth/confirm/route.ts", "await supabase.auth.verifyOtp({ token_hash });"), "auth-confirmation");
  assert.equal(classifyRouteHandler("src/app/api/security/csp-report/route.ts", "const rawBody = await readBoundedBody(request); const limit = MAX_CSP_REPORT_BYTES; const reports = normalizeCspReportPayload(payload);"), "public-csp-report");
});

test("Workspace Projects & Tasks Server Actions are inventoried as User-guarded", async () => {
  const source = await read("src/app/actions/workspace-tasks.ts");
  const actions = extractFunctionBodies(source);
  assert.deepEqual(actions.map((item) => item.name), [
    "createWorkspaceProjectAction",
    "updateWorkspaceProjectAction",
    "createWorkspaceTaskAction",
    "updateWorkspaceTaskAction",
    "updateWorkspaceTaskProgressAction",
    "archiveWorkspaceTaskAction",
    "restoreWorkspaceTaskAction",
  ]);
  assert.match(source, /async function requireWorkspaceWriter\s*\(/);
  assert.match(source, /supabase\.auth\.getUser\(\)/);
  assert.match(source, /expected_user_id/);
  assert.match(source, /current_user_is_platform_admin/);
  assert.match(source, /async function requireWorkspaceOwner\s*\(/);
  const ownerOnlyActions = new Set([
    "createWorkspaceProjectAction",
    "updateWorkspaceProjectAction",
    "updateWorkspaceTaskAction",
    "archiveWorkspaceTaskAction",
    "restoreWorkspaceTaskAction",
  ]);
  for (const action of actions) {
    assert.equal(classifyServerAction("src/app/actions/workspace-tasks.ts", action.name, action.body), "user-guarded", action.name);
    if (ownerOnlyActions.has(action.name)) {
      assert.match(action.body, /requireWorkspaceOwner\s*\(/, `${action.name} must require Workspace Owner`);
    } else {
      assert.match(action.body, /requireWorkspaceWriter\s*\(/, `${action.name} must require an eligible Workspace member`);
    }
  }
});

test("source audit report inventories Server Actions and Route Handlers without promoting unknowns to PASS", async () => {
  const report = await buildSecurityEntrypointReport(root);
  assert.equal(report.summary.serverActions, 40);
  assert.equal(report.summary.routeHandlers, 9);
  assert.equal(report.summary.reviewNeeded, 0);
  assert.match(report.markdown, /not a runtime penetration test/i);
  assert.match(report.markdown, /one-time-token/);
  assert.match(report.markdown, /marker is detected textually/i);
});
