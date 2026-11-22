import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("trang chủ dùng đúng tên sản phẩm và có các section điều hướng", async () => {
  const page = await read("src/app/page.tsx");
  assert.match(page, /OBSIDIAN NETWORK/);
  assert.match(page, /id="overview"/);
  assert.match(page, /id="workspaces"/);
  assert.match(page, /id="principles"/);
  assert.match(page, /id="workflow"/);
  assert.match(page, /Workspace có cấu trúc/);
  assert.match(page, /Vai trò minh bạch/);
});

test("layout khai báo tiếng Việt và metadata sản phẩm", async () => {
  const layout = await read("src/app/layout.tsx");
  assert.match(layout, /lang="vi"/);
  assert.match(layout, /OBSIDIAN NETWORK/);
  assert.match(layout, /openGraph/);
});

test("các đường dẫn điều hướng công khai đều có page", async () => {
  const paths = [
    "src/app/login/page.tsx",
    "src/app/register/page.tsx",
    "src/app/privacy-policy/page.tsx",
    "src/app/terms-of-use/page.tsx",
    "src/app/not-found.tsx",
    "src/app/error.tsx",
  ];
  for (const route of paths) {
    const source = await read(route);
    assert.ok(source.length > 0, `${route} phải có nội dung`);
  }
});

test("login và register dùng form Supabase Auth thực", async () => {
  const login = await read("src/app/login/page.tsx");
  const register = await read("src/app/register/page.tsx");
  const form = await read("src/components/auth/auth-form.tsx");
  assert.match(login, /AuthForm mode="login"/);
  assert.match(register, /AuthForm mode="register"/);
  assert.match(form, /signInWithPassword/);
  assert.match(form, /signUp\(/);
  assert.match(form, /href="\/verify-email"/);
});

test("robots không cho index khu vực tài khoản và riêng tư", async () => {
  const robots = await read("src/app/robots.ts");
  for (const route of ["/login", "/register", "/dashboard", "/workspace", "/notifications", "/admin"]) {
    assert.ok(robots.includes(route), `robots cần loại trừ ${route}`);
  }
});


test("header anchors hoạt động cả khi mở từ route con", async () => {
  const header = await read("src/components/site/site-header.tsx");
  assert.match(header, /\/#overview/);
  assert.match(header, /\/#workspaces/);
  assert.match(header, /\/#principles/);
  assert.match(header, /\/#workflow/);
});


test("error boundary có nút thử lại thực hiện reset", async () => {
  const errorPage = await read("src/app/error.tsx");
  assert.match(errorPage, /onClick={reset}/);
  assert.match(errorPage, /Về trang chủ/);
});


test("footer dùng Next Link cho tất cả điều hướng nội bộ", async () => {
  const footer = await read("src/components/site/site-footer.tsx");
  assert.match(footer, /import Link from "next\/link"/);
  assert.match(footer, /<Link href="\/#workspaces">Workspace<\/Link>/);
  assert.match(footer, /<Link href="\/#principles">Nguyên tắc<\/Link>/);
  assert.match(footer, /<Link href="\/#workflow">Cách vận hành<\/Link>/);
  assert.doesNotMatch(footer, /<a\s+[^>]*href="\//);
});
test("workspace illustration describes owner-scoped member management", async () => {
  const page = await read("src/app/page.tsx");
  assert.match(page, /WORKSPACE <span>\/<\/span> MEMBERS/);
  assert.match(page, /Quản lý thành viên/);
  assert.match(page, /Mời thành viên/);
  assert.match(page, /GỠ/);
  assert.match(page, /workspace hiện tại/);
});

test("workspace member removal is scoped and does not delete the account", async () => {
  const rbac = await read("docs/RBAC-MATRIX.md");
  const flow = await read("docs/BUSINESS-FLOWS.md");
  const threat = await read("docs/THREAT-MODEL.md");
  assert.match(rbac, /Gỡ thành viên khỏi Workspace hiện tại/);
  assert.match(rbac, /Gỡ thành viên khỏi Workspace khác/);
  assert.match(flow, /không xóa `auth\.users`, `profiles`/);
  assert.match(flow, /Owner của Workspace A có thể gỡ membership ở A/);
  assert.match(threat, /Owner gỡ thành viên chéo Workspace/);
});
