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

test("Admin primary navigation groups the three log areas under one Activity entry", async () => {
  const shell = await read("src/components/admin/admin-shell.tsx");
  const logs = await read("src/app/admin/logs/page.tsx");
  assert.ok(shell.includes('label: "TRUNG TÂM"'));
  assert.ok(shell.includes('label: "QUẢN LÝ"'));
  assert.ok(shell.includes('label: "HOẠT ĐỘNG"'));
  assert.ok(shell.includes('label: "HỆ THỐNG"'));
  const activityGroup = shell.slice(shell.indexOf('label: "HOẠT ĐỘNG"'), shell.indexOf('label: "HỆ THỐNG"'));
  assert.ok(activityGroup.includes('href: "/admin/logs"'));
  assert.doesNotMatch(activityGroup, /href: "\/admin\/(?:audit|access-log)"/);
  for (const href of ['/admin/logs', '/admin/audit', '/admin/access-log']) assert.ok(shell.includes(`href="${href}"`), `thiếu tab ${href}`);
  assert.match(shell, /const activeNavKey = section === "audit" \|\| section === "access" \? "logs" : section/);
  assert.match(shell, /aria-current=\{activeNavKey === item\.key \? "page" : undefined\}/);
  assert.doesNotMatch(logs, /<nav className=\{styles\.subnav\}/, "tab Hoạt động chỉ render một lần từ AdminShell");
  assert.match(shell, /href="\/login">Cổng người dùng/);
});

test("Workspace detail avoids a duplicate context rail and keeps its role-aware action navigation", async () => {
  const page = await read("src/app/workspaces/[workspaceId]/page.tsx");
  const css = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  assert.doesNotMatch(page, /styles\.rightRail|styles\.contextCard|styles\.contextTip/);
  assert.match(page, /styles\.leftRail/);
  assert.match(page, /workspace-members/);
  assert.match(page, /workspace-settings/);
  assert.match(page, /workspace-invitations/);
  assert.match(page, /workspace-ownership/);
  assert.match(page, /workspace-lifecycle/);
  assert.match(css, /grid-template-columns: minmax\(205px, 235px\) minmax\(0, 1fr\)/);
});

// OBSIDIAN NAVIGATION DEDUP R5 — WORKSPACE / PROJECT REGRESSION

test("Workspace list and detail expose one directory entry and avoid duplicate switchers", async () => {
  const list = await read("src/app/workspaces/page.tsx");
  const detail = await read("src/app/workspaces/[workspaceId]/page.tsx");
  assert.doesNotMatch(list, /WorkspaceSwitcher|WorkspaceSwitcherItem/);
  assert.match(list, /<WorkspaceList workspaces=\{workspaces\} \/>/);
  assert.doesNotMatch(detail, /WorkspaceSwitcher|switcherRows|switcherMemberships|switcherWorkspaces/);
  assert.doesNotMatch(detail, /Tất cả Workspace|Danh sách Workspace <span/);
  assert.equal((detail.match(/href="\/workspace"/g) ?? []).length, 0, "Workspace detail dùng thanh điều hướng chung để về danh sách");
  assert.doesNotMatch(detail, /href="\/overview"/, "footer không lặp lại điều hướng tổng quan");
  assert.match(detail, /workspace-members|workspace-settings|workspace-invitations|workspace-ownership|workspace-lifecycle/);
});

test("Projects pages use breadcrumb as the single parent-navigation control", async () => {
  const projects = await read("src/app/workspaces/[workspaceId]/projects/page.tsx");
  const project = await read("src/app/workspaces/[workspaceId]/projects/[projectId]/page.tsx");
  assert.doesNotMatch(projects, /href="\/workspace">Workspaces/);
  assert.match(projects, /<Link href=\{`\/workspace\/\$\{workspaceId\}`}\>\{workspace\.name\}<\/Link>/);
  const projectsHeader = projects.slice(projects.indexOf('<header className={styles.header}>'), projects.indexOf('<section className={styles.stats}'));
  assert.doesNotMatch(projectsHeader, /Quay lại Workspace/);
  assert.doesNotMatch(projects, /Mở Project/);
  assert.match(projects, /<h3><Link href=\{`\/workspace\/\$\{workspaceId\}\/projects\/\$\{project\.project_id\}`}\>\{project\.name\}<\/Link><\/h3>/);
  assert.doesNotMatch(project, /href="\/workspace">Workspaces|Tất cả Project/);
  assert.match(project, /<Link href=\{`\/workspace\/\$\{workspaceId\}\/projects`\}>Projects & Tasks<\/Link>/);
});
