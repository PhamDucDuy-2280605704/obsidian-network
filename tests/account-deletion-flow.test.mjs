import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const action = readFileSync(new URL("../src/app/actions/account.ts", import.meta.url), "utf8");
const email = readFileSync(new URL("../src/lib/account/deletion-email.ts", import.meta.url), "utf8");
const confirmation = readFileSync(new URL("../src/app/confirm-deletion/page.tsx", import.meta.url), "utf8");

test("account deletion request is bound to the currently authenticated user", () => {
  assert.match(action, /auth\.getUser\(\)/);
  assert.match(action, /expected_user_id/);
  assert.match(action, /confirm_request/);
});

test("deletion confirmation recipient comes from verified Supabase Auth identity", () => {
  assert.match(action, /!user\.email\s*\|\|\s*!user\.email_confirmed_at/);
  assert.match(action, /sendDeletionConfirmation\(\{\s*requestId:\s*request\.id,\s*email:\s*user\.email/s);
  assert.doesNotMatch(action, /formData\.get\("email"\)/);
});

test("deletion email persists only a SHA-256 token hash", () => {
  assert.match(email, /createHash\("sha256"\)/);
  assert.match(email, /token_hash:\s*hashToken\(token\)/);
  assert.match(email, /randomBytes\(32\)/);
});

test("deletion email enforces a 30-minute expiry and 2-minute resend cooldown", () => {
  assert.match(email, /30\s*\*\s*60_000/);
  assert.match(email, /120_000/);
  assert.match(email, /attempted_at/);
});

test("opening the confirmation page only renders an explicit POST confirmation form", () => {
  assert.match(confirmation, /<form[^>]*action=\{confirmAction\}/s);
  assert.match(confirmation, /Xóa vĩnh viễn tài khoản của tôi/);
  assert.doesNotMatch(confirmation, /await\s+confirmAction\(/);
});

test("confirmation token is one-use and rejected when expired", () => {
  assert.match(confirmation, /\.is\("confirmed_at",\s*null\)/);
  assert.match(confirmation, /\.gt\("expires_at",\s*now\)/);
  assert.match(confirmation, /hashToken\(String\(formData\.get\("token"\)/);
});

test("Auth deletion failure resets the confirmation state and is not reported as success", () => {
  assert.match(confirmation, /auth\.admin\.deleteUser\(request\.user_id\)/);
  assert.match(confirmation, /if\s*\(error\)\s*\{[\s\S]*confirmed_at:\s*null[\s\S]*status=failed/);
  assert.match(confirmation, /status=ok/);
});

test("successful Auth deletion finalizes the retained request through the server-only RPC", () => {
  assert.match(confirmation, /rpc\(\s*["']complete_account_deletion_request["']/);
  assert.match(confirmation, /p_request_id:\s*requestId/);
  assert.match(confirmation, /finalizationResult === true/);
  assert.match(confirmation, /if \(!finalized\)/);
  assert.match(confirmation, /for \(let attempt = 1; attempt <= 2 && !finalized; attempt \+= 1\)/);
  assert.match(confirmation, /finalization failed/);
  assert.match(confirmation, /status=ok-untracked/);
  assert.match(confirmation, /status === ["']ok-untracked["']/);
});
