import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Trang verify-email chỉ có một link quay lại đăng nhập và một khung thông báo", async () => {
  const page = await read("src/app/verify-email/page.tsx");
  // Link "Quay lại đăng nhập" đã nằm trong AuthForm (mode verify-email), trang không được lặp lại.
  assert.doesNotMatch(page, /Quay lại đăng nhập/);
  assert.doesNotMatch(page, /from "next\/link"/);
  // Khung cảnh báo lỗi và khung hướng dẫn chung loại trừ nhau.
  assert.match(page, /params\.status === "invalid" \? \(/);
});

test("Gợi ý Mailpit chỉ hiện khi dùng Supabase local", async () => {
  const helper = await read("src/lib/supabase/local.ts");
  assert.match(helper, /export function isLocalSupabase\(\)/);
  assert.match(helper, /"127\.0\.0\.1"/);

  const form = await read("src/components/auth/auth-form.tsx");
  assert.match(form, /const localMail = isLocalSupabase\(\)/);
  assert.equal((form.match(/localMail\s*\?/g) ?? []).length, 3, "đăng ký, gửi lại xác minh, quên mật khẩu đều phải phân nhánh theo localMail");

  const page = await read("src/app/verify-email/page.tsx");
  assert.match(page, /isLocalSupabase\(\)\s*\?/);
});
