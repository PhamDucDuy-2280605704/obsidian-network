import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = await readFile(path.join(root, "scripts", "test-workspace-invitation-smtp.mjs"), "utf8");

test("SMTP diagnostic uses the existing server-only SMTP variables and implicit TLS", () => {
  for (const key of [
    "OBSIDIAN_AUTH_SMTP_HOST",
    "OBSIDIAN_AUTH_SMTP_USER",
    "OBSIDIAN_AUTH_SMTP_PASS",
    "OBSIDIAN_AUTH_SMTP_FROM",
  ]) {
    assert.ok(script.includes(`process.env.${key}`), `Missing ${key}`);
  }
  assert.match(script, /OBSIDIAN_AUTH_SMTP_SENDER_NAME/);
  assert.match(script, /port:\s*SMTP_PORT/);
  assert.match(script, /const SMTP_PORT = 465/);
  assert.match(script, /secure:\s*true/);
  assert.match(script, /await transport\.verify\(\)/);
  assert.match(script, /await import\("nodemailer"\)/);
});

test("SMTP diagnostic requires an explicit send mode and interactive recipient confirmation", () => {
  assert.match(script, /args\.mode === "send"/);
  assert.match(script, /args\.to/);
  assert.match(script, /await confirmRecipient\(args\.to\)/);
  assert.match(script, /RECIPIENT_CONFIRMATION_MISMATCH/);
  assert.match(script, /INTERACTIVE_CONFIRMATION_REQUIRED/);
  assert.match(script, /VERIFY ONLY: không có email nào được gửi/);
});

test("SMTP diagnostic does not create invitations or access Supabase", () => {
  assert.doesNotMatch(script, /supabase|createWorkspace|invitation_token|token_hash/i);
  assert.match(script, /Không có Workspace, invitation hoặc invitation token nào được tạo/);
  assert.match(script, /transport\.close\(\)/);
});

test("SMTP diagnostic never prints configured secrets or raw server responses", () => {
  assert.match(script, /Không in thông tin xác thực hoặc nội dung phản hồi SMTP/);
  assert.doesNotMatch(script, /console\.(log|error)\(\s*(?:config|error\.message|error\.response)/);
  assert.match(script, /safeErrorCode/);
});
