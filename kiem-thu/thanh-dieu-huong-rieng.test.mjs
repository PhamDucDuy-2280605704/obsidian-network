import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

const PRIVATE_PAGES = [
  ["src/app/workspaces/page.tsx", "workspaces", true],
  ["src/app/workspaces/[workspaceId]/page.tsx", "workspaces", false],
  ["src/app/notifications/page.tsx", "notifications", true],
  ["src/app/notifications/preferences/page.tsx", "notifications", true],
  ["src/app/account/profile/page.tsx", "account", true],
  ["src/app/account/deletion-request/page.tsx", "account", true],
  ["src/app/workspace-invitations/accept/page.tsx", "dashboard", true],
];

test("Mọi trang private dùng PrivateTopbar gắn user.id; thang chữ áp dụng trừ trang Workspace chi tiết đã duyệt", async () => {
  for (const [file, section, scaled] of PRIVATE_PAGES) {
    const page = await read(file);
    const layoutTag = file === "src/app/notifications/page.tsx" ? "MainLayout" : "PrivateTopbar";
    const props = `current="${section}" userId=\\{user\\.id\\} email=\\{user\\.email \\?\\? null\\}`;
    assert.match(page, new RegExp(layoutTag === "MainLayout" ? `<MainLayout ${props}>` : `<PrivateTopbar ${props} />`), file);
    if (scaled) {
      assert.match(page, /className=\{`account-page \$\{privateScale\.scale\}`\}/, `${file} thiếu thang chữ`);
    } else {
      assert.doesNotMatch(page, /privateScale/, `${file} là bố cục đã duyệt, không áp thang chữ chung`);
    }
  }
});

test("PrivateTopbar: điều hướng chính, đánh dấu trang hiện tại và số thông báo tải không chặn trang", async () => {
  const topbar = await read("src/components/private/private-topbar.tsx");
  for (const href of ["/overview", "/workspace", "/notifications", "/profile"]) {
    assert.ok(topbar.includes(`href="${href}"`), `thiếu ${href}`);
  }
  assert.match(topbar, /aria-current=\{current ===/);
  assert.match(topbar, /<Suspense fallback=\{null\}>\s*<UnreadBadge \/>/);
  assert.match(topbar, /count_my_unread_notifications/);
  assert.doesNotMatch(topbar, /href: "\/admin|Quản trị|href="\/">Trang chủ</);
  assert.match(topbar, /async function loadUnreadCount\(\): Promise<number>/);
});

test("Thang chữ dùng chung ghi đè được quy tắc !important toàn cục", async () => {
  const css = await read("src/components/private/private-scale.module.css");
  assert.match(css, /\.scale h2 \{ font-size: var\(--on-size-panel-title\) !important;/);
  assert.match(css, /\.scale h3 \{ font-size: var\(--on-size-card-title\) !important;/);
  assert.match(css, /\.scale \[class\*="eyebrow"\] \{ font-size: var\(--on-size-caption\) !important; font-weight: 700 !important;/);
});

test("Danh sách Workspace: hero, thanh số liệu, danh sách và form tạo trong bố cục hai cột", async () => {
  const page = await read("src/app/workspaces/page.tsx");
  assert.doesNotMatch(page, /SignOutForm/);
  assert.match(page, /href="#tao-workspace"/);
  assert.match(page, /id="tao-workspace"/);
  assert.match(page, /className=\{pageStyles\.stats\}/);
  assert.match(page, /className=\{pageStyles\.split\}/);
  assert.match(page, /<WorkspaceList workspaces=\{workspaces\} \/>/);
  assert.match(page, /action=\{createWorkspaceAction\}/);
  assert.match(page, /name="expected_user_id" value=\{user\.id\}/);
});

test("Dashboard dùng tông tím/cyan, không còn màu vàng cũ", async () => {
  const css = await read("src/components/dashboard/dashboard.module.css");
  assert.doesNotMatch(css, /#d4b58b|#e1c59e|rgba\(212, 181, 139/i);
  assert.match(css, /#b58cff/);
  assert.match(css, /\.verified \{[^}]*rgba\(103, 232, 249/);
  assert.match(css, /\.welcome h1 \{ font-size: clamp\(34px, 4vw, 48px\) !important;/);
});
