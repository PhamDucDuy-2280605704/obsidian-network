import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFile(path.join(root, file), "utf8");
const exists = (file) => access(path.join(root, file));

test("User và Admin dùng hai tên cookie độc lập ở server và proxy; browser chỉ quản lý User", async () => {
  const names = await read("src/lib/supabase/session.ts");
  assert.match(names, /USER_AUTH_COOKIE = "obsidian-user-auth-token"/);
  assert.match(names, /ADMIN_AUTH_COOKIE = "obsidian-admin-auth-token"/);
  const server = await read("src/lib/supabase/server.ts");
  const browser = await read("src/lib/supabase/client.ts");
  const proxy = await read("src/proxy.ts");
  assert.match(server, /createSupabaseServerClient\(\)[\s\S]*USER_AUTH_COOKIE/);
  assert.match(server, /createSupabaseAdminServerClient\(\)[\s\S]*ADMIN_AUTH_COOKIE/);
  assert.match(browser, /createSupabaseBrowserClient\(\)[\s\S]*USER_AUTH_COOKIE/);
  assert.doesNotMatch(browser, /createSupabaseAdminBrowserClient/);
  assert.match(browser, /isSingleton:\s*true/);
  assert.match(proxy, /ADMIN_AUTH_COOKIE/);
  assert.match(proxy, /USER_AUTH_COOKIE/);
  assert.match(proxy, /current_user_is_platform_admin/);
  assert.match(proxy, /\/admin\/login\?status=denied/);
  assert.match(proxy, /\/login\?next=/);
  assert.match(proxy, /Fail closed for private routes even when environment configuration is missing/);
  assert.match(proxy, /adminRoute && !adminLoginRoute[\s\S]*?\/admin\/login\?status=setup/);
  assert.match(proxy, /userProtectedRoute[\s\S]*?\/login\?status=setup/);
});

test("Mỗi cổng có API login/logout/me riêng và guard kiểm tra đúng session", async () => {
  const endpoints = [
    "src/app/api/auth/login/route.ts",
    "src/app/api/auth/logout/route.ts",
    "src/app/api/auth/me/route.ts",
    "src/app/api/admin/auth/login/route.ts",
    "src/app/api/admin/auth/logout/route.ts",
    "src/app/api/admin/auth/me/route.ts",
  ];
  for (const file of endpoints) await exists(file);
  const userLogin = await read(endpoints[0]);
  const adminLogin = await read(endpoints[3]);
  assert.match(userLogin, /createSupabaseServerClient/);
  assert.match(userLogin, /isAdmin === true/);
  assert.match(userLogin, /403/);
  assert.match(adminLogin, /createSupabaseAdminServerClient/);
  assert.match(adminLogin, /isAdmin !== true/);
  assert.match(adminLogin, /403/);
  const guards = await read("src/lib/auth/portal-route-guards.ts");
  assert.match(guards, /export async function requireUser/);
  assert.match(guards, /export async function requireAdmin/);
  assert.match(guards, /createSupabaseServerClient/);
  assert.match(guards, /createSupabaseAdminServerClient/);
});

test("Trang đăng nhập, route, layout User và Admin tách biệt", async () => {
  const userLogin = await read("src/components/auth/auth-form.tsx");
  const adminLogin = await read("src/components/admin/admin-login-form.tsx");
  const adminPage = await read("src/app/admin/login/page.tsx");
  const userNav = await read("src/components/private/private-topbar.tsx");
  const adminShell = await read("src/components/admin/admin-shell.tsx");
  assert.match(userLogin, /current_user_is_platform_admin/);
  assert.match(userLogin, /signOut/);
  assert.match(adminLogin, /fetch\("\/api\/admin\/auth\/login"/);
  assert.match(adminLogin, /credentials:\s*"same-origin"/);
  assert.doesNotMatch(adminLogin, /createSupabaseAdminBrowserClient/);
  assert.match(adminPage, /OBSIDIAN ADMIN/);
  assert.match(adminPage, /createSupabaseAdminServerClient/);
  assert.match(userNav, /href="\/overview"/);
  assert.match(userNav, /href="\/workspace"/);
  assert.match(userNav, /href="\/notifications"/);
  assert.match(userNav, /href="\/profile"/);
  assert.doesNotMatch(userNav, /href="\/admin|Quản trị/);
  assert.match(adminShell, /sidebarNav/);
  assert.match(adminShell, /AdminSignOutForm/);
  assert.doesNotMatch(adminShell, /PrivateTopbar/);
  assert.match(adminShell, /OBSIDIAN ADMIN/);
  for (const route of ["src/app/overview/page.tsx", "src/app/workspace/page.tsx", "src/app/profile/page.tsx"]) await exists(route);
});

test("Migration Admin bổ sung notification, settings, audit và bảo toàn invariant Workspace", async () => {
  const sql = await read("supabase/migrations/20261223120000_separate_admin_portal.sql");
  for (const table of ["system_settings", "system_notifications", "system_notification_reads", "platform_admin_action_logs"]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}`));
  }
  for (const fn of ["list_my_system_notifications", "count_my_unread_system_notifications", "mark_my_system_notification_read", "admin_management_overview", "admin_archive_workspace", "admin_restore_workspace"]) {
    assert.match(sql, new RegExp(`FUNCTION public\\.${fn}`));
  }
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.platform_admins TO service_role/);
  assert.match(sql, /NOT EXISTS \(SELECT 1 FROM public\.platform_admins AS pa WHERE pa\.user_id = u\.id\)/);
  assert.match(sql, /workspace_archived', '\{\}'::jsonb/);
  assert.match(sql, /workspace_restored', '\{\}'::jsonb/);
  assert.doesNotMatch(sql, /source":"platform_admin/);
});

test("Seed có một Admin, ba User, workspace và thông báo mẫu; reset yêu cầu xác nhận local", async () => {
  const seed = await read("supabase/seed.sql");
  assert.match(seed, /admin@obsidian\.net/);
  assert.match(seed, /Admin@123456/);
  assert.match(seed, /pduy14102004@gmail\.com/);
  assert.match(seed, /User@123456/);
  assert.match(seed, /workspace_members/);
  assert.match(seed, /system_notifications/);
  assert.match(seed, /platform_admin_action_logs/);
  const reset = await read("scripts/reset-local-database.mjs");
  assert.match(reset, /--confirm/);
  assert.match(reset, /SUPABASE_DB_URL/);
  assert.match(reset, /NODE_ENV === "production"/);
  assert.match(reset, /\["supabase", "db", "reset"\]/);
});
