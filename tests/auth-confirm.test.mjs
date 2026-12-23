import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Route /auth/confirm hỗ trợ token_hash và code, chỉ nhận loại OTP đăng ký", async () => {
  const route = await read("src/app/auth/confirm/route.ts");
  assert.match(route, /verifyOtp\(\{ type: type as EmailOtpType, token_hash: tokenHash as string \}\)/);
  assert.match(route, /exchangeCodeForSession\(code as string\)/);
  assert.match(route, /new Set<string>\(\["email", "signup"\]\)/);
  assert.match(route, /\/verify-email\?status=invalid/);
});

test("Hai auth callback dùng cookie User Portal khi đổi PKCE code", async () => {
  const confirm = await read("src/app/auth/confirm/route.ts");
  const callback = await read("src/app/auth/callback/route.ts");

  for (const route of [confirm, callback]) {
    assert.match(route, /USER_AUTH_COOKIE/);
    assert.match(route, /cookieOptions:\s*\{[\s\S]*?name:\s*USER_AUTH_COOKIE/);
    assert.match(route, /secure:\s*request\.nextUrl\.protocol === "https:"/);
    assert.match(route, /exchangeCodeForSession/);
  }
});

test("Route /auth/confirm kiểm tra đích, tắt cache và không ghi token vào log", async () => {
  const route = await read("src/app/auth/confirm/route.ts");
  assert.match(route, /safeInternalPath\(value, DEFAULT_RETURN_PATH\)/);
  assert.match(route, /path\.startsWith\("\/auth\/"\)/);
  assert.match(route, /Cache-Control", "private, no-store"/);
  const logLines = route.split("\n").filter((line) => line.includes("console."));
  assert.ok(logLines.length >= 3, "cần log lý do thất bại để chẩn đoán");
  for (const line of logLines) {
    // Bỏ nội dung chuỗi ký tự cố định, chỉ xét biến được đưa vào log (không được là token hay mã xác thực).
    const withoutLiterals = line.replace(/"[^"]*"|`[^`]*`/g, '""');
    assert.doesNotMatch(withoutLiterals, /tokenHash|requestUrl|searchParams|(?<![.\w])code(?![\w])/, `log không được chứa token: ${line.trim()}`);
  }
});

test("AuthForm dùng /auth/confirm cho email xác minh và không mang query của return path", async () => {
  const form = await read("src/components/auth/auth-form.tsx");
  assert.doesNotMatch(form, /authCallbackUrl/);
  assert.equal((form.match(/emailRedirectTo: authConfirmUrl\(returnTo\)/g) ?? []).length, 2);
  assert.match(form, /new URL\("\/auth\/confirm", window\.location\.origin\)/);
  assert.match(form, /returnTo\.includes\("\?"\) \|\| returnTo\.includes\("#"\) \? DEFAULT_RETURN_PATH : returnTo/);
});
