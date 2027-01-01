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
    if (scaled) assert.match(page, /className=\{`account-page \$\{privateScale\.scale\}`\}/, `${file} thiếu thang chữ`);
    else assert.doesNotMatch(page, /privateScale/, `${file} là bố cục đã duyệt, không áp thang chữ chung`);
  }
});

test("PrivateTopbar giữ điều hướng, aria-current và badge thông báo không chặn trang", async () => {
  const topbar = await read("src/components/private/private-topbar.tsx");
  for (const href of ["/overview", "/workspace", "/notifications", "/profile"]) assert.ok(topbar.includes(`href="${href}"`), `thiếu ${href}`);
  assert.match(topbar, /aria-current=\{current ===/);
  assert.match(topbar, /<Suspense fallback=\{null\}>\s*<UnreadBadge \/>/);
  assert.match(topbar, /count_my_unread_notifications/);
  assert.doesNotMatch(topbar, /href: "\/admin|Quản trị|href="\/">Trang chủ</);
  assert.match(topbar, /async function loadUnreadCount\(\): Promise<number>/);
});

test("Thang chữ private dùng token theo component, không cần override !important", async () => {
  const css = await read("src/components/private/private-scale.module.css");
  assert.match(css, /\.scale h2\s*\{[^}]*font-size:\s*var\(--on-size-panel-title\)/s);
  assert.match(css, /\.scale h3\s*\{[^}]*font-size:\s*var\(--on-size-card-title\)/s);
  assert.match(css, /\.scale \[class\*="eyebrow"\]\s*\{[^}]*font-size:\s*var\(--on-size-caption\)/s);
  assert.doesNotMatch(css, /!important/);
});

test("Danh sách Workspace có hero, thanh số liệu, danh sách và form tạo trong bố cục hai cột", async () => {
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

test("Dashboard dùng tông tím/cyan và heading theo token chung", async () => {
  const css = await read("src/components/dashboard/dashboard.module.css");
  const type = await read("src/components/dashboard/dashboard.module.css");
  assert.doesNotMatch(css, /#d4b58b|#e1c59e|rgba\(212, 181, 139/i);
  assert.match(css, /#b58cff/);
  assert.match(css, /\.verified \{[^}]*rgba\(103, 232, 249/);
  assert.match(type, /\.welcome h1\s*\{[^}]*font-size:\s*clamp\(34px, 4vw, 48px\)/s);
});

test("User Portal navigation uses the shared icon registry and keeps every primary label visible", async () => {
  const topbar = await read("src/components/private/private-topbar.tsx");
  const icons = await read("src/components/ui/icon.tsx");
  for (const [name, label, href] of [
    ["dashboard", "Tổng quan", "/overview"],
    ["workspace", "Workspace", "/workspace"],
    ["bell", "Thông báo", "/notifications"],
  ]) {
    assert.ok(topbar.includes(`name="${name}"`), `thiếu icon ${name}`);
    assert.ok(topbar.includes(`<span>${label}</span>`), `thiếu nhãn ${label}`);
    assert.ok(topbar.includes(`href="${href}"`), `thiếu lối vào ${href}`);
  }
  assert.match(icons, /export type IconName/);
  assert.match(icons, /aria-hidden="true"/);
  assert.match(topbar, /<Suspense fallback=\{null\}>\s*<UnreadBadge \/>/);
});

test("Admin Portal navigation is grouped and exposes direct audit, access and settings routes", async () => {
  const shell = await read("src/components/admin/admin-shell.tsx");
  for (const [group, href] of [
    ["TRUNG TÂM", "/admin"],
    ["QUẢN LÝ", "/admin/users"],
    ["GIÁM SÁT & BẢO MẬT", "/admin/audit"],
    ["HỆ THỐNG", "/admin/settings"],
  ]) {
    assert.ok(shell.includes(group), `thiếu nhóm ${group}`);
    assert.ok(shell.includes(`href: "${href}"`), `thiếu route ${href}`);
  }
  assert.ok(shell.includes('href: "/admin/access-log"'));
  assert.ok(shell.includes('href: "/admin/workspaces"'));
  assert.match(shell, /aria-current=\{section === item\.key \? "page" : undefined\}/);
  assert.match(shell, /href="\/login">Cổng người dùng/);
});
