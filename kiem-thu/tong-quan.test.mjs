import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Dashboard authenticates before loading core data and notification counters in parallel", async () => {
  const page = await read("src/app/dashboard/page.tsx");
  assert.match(page, /await connection\(\)/);
  assert.match(page, /supabase\.auth\.getUser\(\)/);
  assert.match(page, /redirect\("\/login\?next=%2Fdashboard"\)/);
  assert.match(page, /\.from\("profiles"\)/);
  assert.match(page, /\.from\("workspace_tasks"\)/);
  assert.match(page, /\.from\("workspace_members"\)/);
  assert.ok(page.indexOf("supabase.auth.getUser()") < page.indexOf('.from("profiles")'));
  assert.match(page, /supabase\.rpc\("count_my_unread_notifications"\)/);
  assert.match(page, /supabase\.rpc\("count_my_unread_system_notifications"\)/);
  assert.doesNotMatch(page, /service_role|SERVICE_ROLE|sb_secret_/i);
});

test("Dashboard focuses on one next action and two essential lists", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  assert.match(shell, /const next =/);
  assert.match(shell, /data-tour="next"/);
  assert.match(shell, /data-tour="tasks"/);
  assert.match(shell, /data-tour="groups"/);
  assert.match(shell, /Việc của tôi/);
  assert.match(shell, /Workspace của tôi/);
  assert.match(shell, /href="\/workspace"/);
  assert.doesNotMatch(shell, /overviewStats|totalUnreadNotificationCount|notifications-heading|how-heading|account-heading|WorkspaceSwitcher/);
});

test("The next action respects task loading, assigned-task priority, email verification and empty Workspace states", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  assert.match(shell, /workspaceLoadError/);
  assert.match(shell, /tasks === null/);
  assert.match(shell, /nextTask/);
  assert.match(shell, /!emailConfirmed/);
  assert.match(shell, /!firstWorkspace/);
  assert.match(shell, /projectsOf\(nextTask\.workspace_id\)/);
});

test("Dashboard guide only points to elements that exist after simplification", async () => {
  const guide = await read("src/components/dashboard/guide-tour.tsx");
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  const topbar = await read("src/components/private/private-topbar.tsx");
  for (const target of ["next", "tasks", "groups"]) {
    assert.ok(guide.includes(`target: "${target}"`), `thiếu tour target ${target}`);
    assert.ok(shell.includes(`data-tour="${target}"`), `không có phần tử ${target}`);
  }
  assert.match(guide, /target: "nav"/);
  assert.match(topbar, /data-tour="nav"/);
  assert.match(guide, /target: "replay"/);
  assert.match(guide, /data-tour="replay"/);
  assert.doesNotMatch(guide, /target: "(?:how|inbox|account)"/);
});

test("Notifications and account settings remain available from the shared navigation", async () => {
  const topbar = await read("src/components/private/private-topbar.tsx");
  const deletion = await read("src/app/account/deletion-request/page.tsx");
  assert.ok(topbar.includes('href="/overview"'));
  assert.ok(topbar.includes('href="/workspace"'));
  assert.ok(topbar.includes('href="/notifications"'));
  assert.ok(topbar.includes('href="/profile"'));
  assert.match(topbar, /<Suspense fallback=\{null\}>\s*<UnreadBadge \/>/);
  assert.match(deletion, /account-deletion|deletion/i);
});

test("Dashboard legacy URL still canonicalizes while the current URL remains protected", async () => {
  const smoke = await read("scripts/smoke-check.mjs");
  const proxy = await read("src/proxy.ts");
  assert.match(smoke, /checkCanonicalRedirect\(\s*"\/dashboard"\s*,\s*"\/overview"\s*\)/);
  assert.match(smoke, /checkProtected\("\/overview"\)/);
  assert.match(proxy, /if \(pathname === "\/dashboard"\) return `\/overview\$\{search\}`/);
});

// OBSIDIAN NAVIGATION DEDUP R5 — DASHBOARD REGRESSION

test("Dashboard không lặp liên kết Workspace và không hiển thị lại việc ưu tiên trong danh sách", async () => {
  const shell = await read("src/components/dashboard/dashboard-shell.tsx");
  const thresholdMatch = shell.match(/workspaces\.length > (\d+)/);
  assert.ok(thresholdMatch, "phải có ngưỡng hiển thị liên kết danh sách đầy đủ");
  const threshold = Number(thresholdMatch[1]);
  assert.equal(threshold, 5);
  assert.deepEqual([0, 1, 5, 6].map((count) => count > threshold), [false, false, false, true]);
  assert.match(shell, /workspaces\.slice\(0, 5\)/, "Dashboard chỉ hiển thị tối đa 5 Workspace");
  assert.match(shell, /workspaces\.length === 0/, "trạng thái 0 Workspace vẫn có empty state");
  assert.match(shell, /Xem tất cả Workspace \(\{workspaces\.length\}\)/);
  assert.equal((shell.match(/href="\/workspace"/g) ?? []).length, 1, "Dashboard chỉ có một liên kết trực tiếp tới danh sách Workspace");
  assert.doesNotMatch(shell, /<footer[\s\S]*?href="\/workspace"/, "footer không lặp lại liên kết Workspace");
  assert.match(shell, /const otherTasks = tasks === null \? \[\] : \(workspaceLoadError \? tasks : tasks\.slice\(1\)\)\.slice\(0, 5\)/);
  assert.match(shell, /otherTasks\.length === 0[\s\S]*?Việc ưu tiên đã hiển thị ở trên/);
  assert.match(shell, /otherTasks\.map\(\(task\) =>/);
  assert.match(shell, /tasks === null[\s\S]*?href: "\/overview", action: "Tải lại"/);
});
