import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("SignOutForm gửi expected_user_id để signOutAction chống nhầm phiên", async () => {
  const form = await read("src/components/auth/sign-out-form.tsx");
  assert.match(form, /action=\{signOutAction\}/);
  assert.match(form, /name="expected_user_id" value=\{userId\}/);
  assert.match(form, /Đăng xuất/);
});

test("Navbar User chỉ có Tổng quan và Workspace; tiện ích tài khoản nằm trong dropdown", async () => {
  const topbar = await read("src/components/private/private-topbar.tsx");
  assert.match(topbar, /<SignOutForm userId=\{userId\}/);
  assert.match(topbar, /href="\/" aria-label=/);
  assert.match(topbar, /href="\/overview"/);
  assert.match(topbar, /href="\/workspace"/);
  assert.match(topbar, /href="\/notifications"/);
  assert.match(topbar, /href="\/profile">Hồ sơ cá nhân/);
  assert.doesNotMatch(topbar, /href="\/admin|Quản trị|>Trang chủ</);
  const dashboardPage = await read("src/app/dashboard/page.tsx");
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  assert.match(dashboardPage, /userId=\{user\.id\}/);
  assert.match(shell, /<MainLayout current="dashboard" userId=\{userId\}/);
});

test("Trang chủ không còn chuyển hướng người đã đăng nhập và header đổi sang lối vào Workspace", async () => {
  const home = await read("src/app/page.tsx");
  assert.doesNotMatch(home, /redirect\("\/workspaces"\)/);
  assert.match(home, /<SiteHeader authenticated=\{authenticated\} \/>/);

  const header = await read("src/components/site/site-header.tsx");
  assert.match(header, /authenticated = false/);
  assert.match(header, /Vào Workspace/);
  // Khách chưa đăng nhập vẫn thấy Đăng nhập và Tạo tài khoản như cũ.
  assert.match(header, /href="\/login"/);
  assert.match(header, /href="\/register"/);
});

test("Dashboard dùng thang chữ chuẩn và ghi đè được quy tắc !important toàn cục", async () => {
  const css = await read("src/components/dashboard/dashboard.module.css");
  assert.match(css, /\.sectionHeading h2 \{ font-size: var\(--on-size-panel-title\) !important;/);
  assert.match(css, /\.dependencyCard h3 \{ font-size: var\(--on-size-card-title\) !important;/);
  assert.match(css, /\.eyebrow \{ font-size: var\(--on-size-caption\) !important; font-weight: 700 !important;/);
  assert.match(css, /\.signOut \{/);
  assert.match(css, /\.dependencyCard p \+ p \{ margin-top: 16px; \}/);
});

test("Giao diện người dùng không hiển thị nhãn nội bộ MODULE n", async () => {
  const notifications = await read("src/app/notifications/page.tsx");
  assert.doesNotMatch(notifications, /eyebrow">[^<]*MODULE \d/i);
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  assert.doesNotMatch(shell, />\s*MODULE \d/i);
});
