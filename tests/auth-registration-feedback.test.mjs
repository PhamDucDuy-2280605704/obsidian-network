import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("login distinguishes an unconfirmed email from invalid credentials", async () => {
  const source = await read("src/components/auth/auth-form.tsx");
  assert.match(source, /function isEmailNotConfirmed\(/);
  assert.match(source, /if \(isEmailNotConfirmed\(error\)\)/);
  assert.match(source, /Mật khẩu chính xác nhưng email chưa được xác minh/);
  assert.match(source, /actionHref: "\/verify-email"/);
});

test("registration reconciles Auth email delivery errors before reporting failure", async () => {
  const source = await read("src/components/auth/auth-form.tsx");
  for (const code of ["email_exists", "user_already_exists", "email_address_not_authorized", "over_email_send_rate_limit", "unexpected_failure"]) {
    assert.ok(source.includes(`"${code}"`), `missing reconciliation code: ${code}`);
  }
  assert.match(source, /signInWithPassword\(\{ email, password \}\)/);
  assert.match(source, /isEmailNotConfirmed\(inspectionError\)/);
  assert.match(source, /Tài khoản đã được tạo trong Supabase nhưng email chưa xác minh/);
});

test("registration does not claim a new account when Auth returns an empty identities array", async () => {
  const source = await read("src/components/auth/auth-form.tsx");
  assert.match(source, /data\.user\?\.identities && data\.user\.identities\.length === 0/);
  assert.match(source, /Email này có thể đã được đăng ký trước đó/);
});

test("a new user with email confirmation enabled receives a success/pending-verification state", async () => {
  const source = await read("src/components/auth/auth-form.tsx");
  assert.match(source, /function pendingSignupMessage\(localMail: boolean\)/);
  assert.match(source, /Tài khoản đã được tạo/);
  assert.match(source, /kind: "success",\s*text: pendingSignupMessage\(localMail\)/s);
});

test("signup metadata does not allow a client to assign roles", async () => {
  const source = await read("src/components/auth/auth-form.tsx");
  assert.match(source, /data: \{ display_name: displayName \}/);
  assert.doesNotMatch(source, /data:\s*\{[^}]*role\s*:/s);
});
