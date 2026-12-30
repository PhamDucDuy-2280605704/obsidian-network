import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Workspace invitation flow keeps token, identity, email and delivery checks server-side", async () => {
  const actions = await read("src/app/actions/workspaces.ts");
  const mailer = await read("src/lib/workspaces/mailer.ts");
  const migration = await read("supabase/migrations/20261124162332_workspace_invitations.sql");
  const sqlTest = await read("supabase/tests/workspace_invitations.test.sql");

  assert.match(actions, /randomBytes\(32\)/);
  assert.match(actions, /createHash\("sha256"\)/);
  assert.match(actions, /p_token_hash:\s*tokenHash/);
  assert.match(actions, /requireExpectedUser\(formData, user\.id, "\/workspace-invitations\/accept"\)/);
  assert.match(migration, /v_invitation\.expires_at <= pg_catalog\.now\(\)/);
  assert.match(migration, /v_invitation\.email_normalized <> v_email/);
  assert.match(migration, /v_invitation\.status <> 'pending'/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.record_workspace_invitation_delivery\(uuid, text, text\) TO service_role/);
  assert.match(actions, /p_delivery_status: "failed"/);
  assert.match(actions, /p_delivery_status: "sent"/);
  assert.match(mailer, /Idempotency-Key/);
  assert.match(mailer, /escapeEmailHtml\(input\.workspaceName\)/);
  assert.match(sqlTest, /Only a 64-character SHA-256 token hash is stored/);
  assert.match(sqlTest, /Wrong-email user cannot accept the invitation/);
  assert.match(sqlTest, /Unverified email cannot accept an invitation/);
  assert.match(sqlTest, /An accepted token cannot be replayed/);
  assert.match(sqlTest, /Revoked invitation token cannot be accepted/);
  assert.match(sqlTest, /Pre-resend invitation token cannot be accepted/);
  assert.match(sqlTest, /The rotated invitation token can still be accepted/);
  assert.match(sqlTest, /Only the rotated invitation token creates the invited membership/);
  assert.match(sqlTest, /Expired pending invitation cannot be accepted/);
});

test("System notification SQL acceptance covers broadcast and targeted recipient isolation", async () => {
  const migration = await read("supabase/migrations/20261223120000_separate_admin_portal.sql");
  const sqlTest = await read("supabase/tests/admin_system_notification_audit_atomic.test.sql");
  const actions = await read("src/app/admin/notifications/actions.ts");

  assert.match(migration, /WHERE n\.target_user_id IS NULL OR n\.target_user_id = auth\.uid\(\)/);
  assert.match(migration, /n\.id = p_notification_id[\s\S]*?n\.target_user_id IS NULL OR n\.target_user_id = auth\.uid\(\)/);
  assert.match(actions, /recipientMode !== "all" && recipientMode !== "specific"/);
  assert.match(actions, /service\.auth\.admin\.getUserById\(submittedTargetUserId\)/);
  assert.match(sqlTest, /Direct recipient sees exactly one targeted notice plus the broadcast/);
  assert.match(sqlTest, /Unrelated user sees only the new broadcast in addition to their baseline/);
  assert.match(sqlTest, /Unrelated user cannot see the targeted notification/);
  assert.match(sqlTest, /Unrelated user cannot mark another user targeted notification as read/);
  assert.match(sqlTest, /read markers cascade when the notification is deleted/);
});


test("Malformed invitation tokens are rejected before Supabase/Auth access", async () => {
  const page = await read("src/app/workspace-invitations/accept/page.tsx");
  assert.match(page, /token\.length\s*>=\s*32/);
  assert.match(page, /token\.length\s*<=\s*128/);
  assert.match(page, /\^\[A-Za-z0-9_-\]\+\$/);
  assert.match(page, /if\s*\(!validToken\)/);

  const guardIndex = page.indexOf("if (!validToken)");
  const configIndex = page.indexOf("if (!isSupabaseConfigured())");
  const clientIndex = page.indexOf("const supabase = await createSupabaseServerClient()");
  const authIndex = page.indexOf("supabase.auth.getUser()");
  assert.ok(guardIndex >= 0, "invalid-token guard is missing");
  assert.ok(configIndex > guardIndex, "Supabase configuration is checked before invalid-token rejection");
  assert.ok(clientIndex > guardIndex, "Supabase client is created before invalid-token rejection");
  assert.ok(authIndex > guardIndex, "Auth is queried before invalid-token rejection");
  assert.ok(configIndex > 0 && clientIndex > configIndex && authIndex > clientIndex);

  const invalidBranch = page.slice(guardIndex, configIndex);
  assert.match(invalidBranch, /Liên kết lời mời không hợp lệ/);
  assert.match(invalidBranch, /href="\/login"/);
  assert.doesNotMatch(invalidBranch, /<form|acceptWorkspaceInvitationAction/);
});

test("Workspace invitation acceptance stays behind User Portal authentication and preserves full next path", async () => {
  const proxy = await read("src/proxy.ts");
  assert.match(proxy, /pathname === "\/workspace-invitations\/accept"/);
  assert.match(proxy, /if \(userProtectedRoute\)/);
  assert.match(proxy, /const next = `\$\{pathname\}\$\{search\}`/);
  assert.match(proxy, /return nextWithCookies\(request, response, `\/login\?next=\$\{encodeURIComponent\(next\)\}`\)/);
});


test("Workspace member removal and invitation lifecycle require explicit server-side confirmation", async () => {
  const actions = await read("src/app/actions/workspaces.ts");
  const page = await read("src/app/workspaces/[workspaceId]/page.tsx");

  const actionBody = (name) => {
    const start = actions.indexOf(`export async function ${name}(`);
    assert.ok(start >= 0, `${name} is missing`);
    const next = actions.indexOf("\nexport async function ", start + 1);
    return actions.slice(start, next < 0 ? actions.length : next);
  };

  for (const [name, confirmation, rpcName] of [
    ["removeWorkspaceMemberAction", "confirm_remove", "remove_workspace_member"],
    ["resendWorkspaceInvitationAction", "confirm_resend", "resend_workspace_invitation"],
    ["revokeWorkspaceInvitationAction", "confirm_revoke", "revoke_workspace_invitation"],
  ]) {
    const body = actionBody(name);
    const guard = body.indexOf(`formData.get("${confirmation}") !== "yes"`);
    const mutation = body.indexOf(`supabase.rpc("${rpcName}"`);
    assert.ok(guard >= 0, `${name} must reject a missing confirmation`);
    assert.ok(mutation > guard, `${name} must verify confirmation before its RPC`);
  }

  assert.match(page, /<form action={removeWorkspaceMemberAction}>[\s\S]*?name="confirm_remove" value="yes" required[\s\S]*?<button[^>]*>Gỡ thành viên/);
  assert.match(page, /<form action={resendWorkspaceInvitationAction}>[\s\S]*?name="confirm_resend" value="yes" required[\s\S]*?<button[^>]*>Gửi lại lời mời/);
  assert.match(page, /<form action={revokeWorkspaceInvitationAction}>[\s\S]*?name="confirm_revoke" value="yes" required[\s\S]*?<button[^>]*>Thu hồi lời mời/);
});

test("Workspace invitation lifecycle labels are localized and distinguish provider acceptance from inbox delivery", async () => {
  const page = await read("src/app/workspaces/[workspaceId]/page.tsx");
  assert.match(page, /case "pending": return "Đang chờ"/);
  assert.match(page, /case "accepted": return "Đã chấp nhận"/);
  assert.match(page, /case "revoked": return "Đã thu hồi"/);
  assert.match(page, /case "expired": return "Đã hết hạn"/);
  assert.match(page, /case "queued": return "Chưa xác nhận kết quả gửi"/);
  assert.match(page, /case "sent": return "Nhà cung cấp đã chấp nhận yêu cầu"/);
  assert.match(page, /case "failed": return "Gửi thất bại"/);
  assert.match(page, /invitationDeliveryErrorLabel\(invitation\.last_delivery_error_code\)/);
  assert.doesNotMatch(page, /Trạng thái: \{invitation\.status\} · gửi: \{invitation\.delivery_status\}/);
});
