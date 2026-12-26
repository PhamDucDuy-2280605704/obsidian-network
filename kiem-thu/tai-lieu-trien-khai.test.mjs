import test from "node:test";
import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  }));
  return files.flat();
}

test("Mọi biến môi trường mà mã nguồn đọc đều được ghi trong docs/DEPLOYMENT.md", async () => {
  const files = (await walk(path.join(root, "src"))).filter((file) => /\.(ts|tsx)$/.test(file));
  const names = new Set();
  for (const file of files) {
    for (const match of (await readFile(file, "utf8")).matchAll(/process\.env\.([A-Z0-9_]+)/g)) names.add(match[1]);
  }
  names.delete("NODE_ENV");
  assert.ok(names.size >= 8, `quét được quá ít biến (${names.size}), regex có thể đã hỏng`);
  const docs = await read("docs/DEPLOYMENT.md");
  for (const name of names) assert.ok(docs.includes(`\`${name}\``), `docs/DEPLOYMENT.md thiếu biến ${name}`);
});

test("README phản ánh đúng trạng thái và chỉ trỏ tới tài liệu có thật", async () => {
  const readme = await read("README.md");
  for (const stale of ["Module 5 — In-app Notifications: chưa triển khai", "Chưa tạo Supabase Hosted Project", "APPLY-MODULE4", "FINAL-MODULE4-QA"]) {
    assert.ok(!readme.includes(stale), `README còn câu lỗi thời: ${stale}`);
  }
  assert.match(readme, /\| Platform Admin \| Admin Portal riêng/);
  assert.match(readme, /--remote/);
  for (const match of readme.matchAll(/`(docs\/[A-Za-z0-9_.-]+\.md)`/g)) {
    await access(path.join(root, match[1]));
  }
});

test("Tài liệu không chứa khoá bí mật hay token thật", async () => {
  for (const file of ["README.md", "docs/DEPLOYMENT.md", "docs/PLATFORM-ADMIN.md", "docs/ROUTE-INVENTORY.md", ".env.example"]) {
    const text = await read(file);
    assert.doesNotMatch(text, /sb_secret_[A-Za-z0-9]{8,}/, `${file}: có vẻ chứa secret key Supabase`);
    // Cho phép chữ giữ chỗ như sb_publishable_REPLACE_WITH_LOCAL_KEY; chỉ bắt chuỗi trông như khoá thật (có chữ thường lẫn số).
    const realLooking = [...text.matchAll(/sb_publishable_([A-Za-z0-9_]{16,})/g)].filter((match) => !/REPLACE|YOUR|PLACEHOLDER|EXAMPLE/i.test(match[1]));
    assert.deepEqual(realLooking.map((match) => match[0]), [], `${file}: không đưa khoá publishable thật vào tài liệu`);
    assert.doesNotMatch(text, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, `${file}: có vẻ chứa JWT`);
    assert.doesNotMatch(text, /\bre_[A-Za-z0-9]{20,}/, `${file}: có vẻ chứa khoá Resend`);
  }
});

test("Bộ kiểm tra cấu hình trên project thật chỉ chứa câu SELECT, không thay đổi gì", async () => {
  const sql = await read("supabase/checks/platform_admin_production_readonly_checks.sql");
  const code = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .replace(/'(?:[^']|'')*'/g, "''");
  assert.match(code, /\bselect\b/i);
  assert.doesNotMatch(code, /\b(?:insert|update|delete|drop|alter|create|truncate|grant|revoke|set|call|execute)\b/i, "bộ kiểm tra không được chứa lệnh thay đổi dữ liệu hay cấu hình");
});
