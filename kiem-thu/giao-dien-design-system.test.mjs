import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("six-module UI shares one token source and does not restore the old global typography block", async () => {
  const layout = await read("src/app/layout.tsx");
  const globals = await read("src/app/globals.css");
  const typography = await read("src/app/typography.css");
  const foundation = await read("src/app/ui-foundation.css");
  assert.match(layout, /globals\.css";\s*import "\.\/typography\.css";\s*import "\.\/ui-foundation\.css"/);
  assert.doesNotMatch(globals, /OBSIDIAN NETWORK TYPOGRAPHY CLARITY START/);
  assert.match(globals, /Workspace illustration uses the same type scale/);
  assert.match(globals, /\.workspace-window \{/);
  assert.match(typography, /--on-size-body:\s*16px/);
  assert.match(typography, /--on-dark-strong:\s*#f2f4f6/);
  assert.match(foundation, /--on-accent:\s*#b58cff/);
});

test("the old public gold is no longer a competing primary brand accent", async () => {
  const globals = await read("src/app/globals.css");
  assert.doesNotMatch(globals, /#d4b58b|rgba\(212,\s*181,\s*139/);
});

test("tablet Admin navigation keeps readable labels instead of collapsing to icon-only links", async () => {
  const css = await read("src/components/admin/admin.module.css");
  assert.match(css, /@media\s*\(max-width:\s*980px\)[\s\S]*?\.adminRoot\s*\{[^}]*214px/);
  assert.doesNotMatch(css, /\.sidebarLinkActive\s*\{\s*font-size:\s*0/);
  assert.match(css, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.sidebarNav\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.sidebarLink,\s*\.sidebarLinkActive\s*\{[^}]*white-space:\s*nowrap/s);
});

test("system notification inbox does not show an empty state when system notifications exist", async () => {
  const page = await read("src/app/notifications/page.tsx");
  assert.match(page, /notifications\.length === 0 \? \(visibleSystemNotifications\.length === 0 \?/);
  assert.match(page, /\) : null\) : \(/);
  assert.match(page, /list_my_system_notifications/);
});

test("Admin recipient table does not print an entire raw user UUID as its primary label", async () => {
  const page = await read("src/app/admin/notifications/page.tsx");
  assert.match(page, /Tài khoản được chỉ định/);
  assert.match(page, /slice\(0, 8\)/);
  assert.doesNotMatch(page, /`Tài khoản \$\{item\.target_user_id\}`/);
});

test("Workspace and Notifications have a consolidated min-width-safe mobile layout", async () => {
  const workspace = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  const notifications = await read("src/app/notifications/notifications.module.css");
  assert.match(workspace, /UI CONSOLIDATED RESPONSIVE RULES/);
  assert.match(workspace, /min-width:\s*0/);
  assert.match(notifications, /UI NOTIFICATIONS RESPONSIVE RULES/);
  assert.match(notifications, /overflow-wrap:\s*anywhere/);
});
test("UI/UX Batch 01 shares interaction tokens across the six product modules", async () => {
  const foundation = await read("src/app/ui-foundation.css");
  const globals = await read("src/app/globals.css");
  const userNav = await read("src/components/private/private-topbar.module.css");
  const admin = await read("src/components/admin/admin.module.css");
  const dashboard = await read("src/components/dashboard/dashboard.module.css");
  const workspaceList = await read("src/components/workspaces/workspace-list.module.css");
  const workspaceDetail = await read("src/app/workspaces/[workspaceId]/workspace.module.css");
  const notifications = await read("src/app/notifications/notifications.module.css");

  assert.match(foundation, /--on-radius-control:\s*9px/);
  assert.match(foundation, /--on-radius-card:\s*13px/);
  assert.match(foundation, /--on-control-height:\s*44px/);
  assert.match(foundation, /prefers-reduced-motion:\s*reduce/);
  assert.match(globals, /UI\/UX POLISH BATCH 01 — PUBLIC HOME & ACCOUNT START/);
  assert.match(userNav, /UI\/UX POLISH BATCH 01 — USER PORTAL NAVIGATION START/);
  assert.match(admin, /UI\/UX POLISH BATCH 01 — PLATFORM ADMIN START/);
  assert.match(dashboard, /UI\/UX POLISH BATCH 01 — DASHBOARD START/);
  assert.match(workspaceList, /UI\/UX POLISH BATCH 01 — WORKSPACE LIST START/);
  assert.match(workspaceDetail, /UI\/UX POLISH BATCH 01 — WORKSPACE DETAIL START/);
  assert.match(notifications, /UI\/UX POLISH BATCH 01 — NOTIFICATIONS START/);
});

test("Dashboard stays compact and shares the common interaction tokens", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  const dashboard = await read("src/components/dashboard/dashboard.module.css");
  const panels = await read("src/components/dashboard/start.module.css");
  const foundation = await read("src/app/ui-foundation.css");
  assert.match(shell, /className=\{start\.next\}/);
  assert.match(shell, /className=\{start\.columns\}/);
  assert.match(shell, /data-tour="tasks"/);
  assert.match(shell, /data-tour="groups"/);
  assert.doesNotMatch(shell, /overviewStats|totalUnreadNotificationCount|how-heading|account-heading/);
  assert.match(dashboard, /--on-radius-card/);
  assert.match(panels, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(panels, /@media \(max-width: 760px\)/);
  assert.match(foundation, /--on-control-height:\s*44px/);
});