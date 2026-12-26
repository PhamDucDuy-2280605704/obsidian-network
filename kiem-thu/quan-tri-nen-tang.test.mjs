import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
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

const MIGRATION = "supabase/migrations/20261212120000_platform_admin_readonly_console.sql";
const ADMIN_FUNCTIONS = [
  ["current_user_is_platform_admin", "()"],
  ["admin_platform_overview", "()"],
  ["admin_list_workspaces", "(text, text, integer, integer)"],
  ["admin_open_workspace", "(uuid)"],
  ["admin_list_workspace_invitations", "(uuid)"],
  ["admin_list_audit_logs", "(uuid, integer, integer)"],
  ["admin_list_access_logs", "(integer, integer)"],
];

function functionBody(sql, name) {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  assert.ok(start >= 0, `thiếu hàm ${name}`);
  const end = sql.indexOf("$function$;", sql.indexOf("AS $function$", start));
  return sql.slice(start, end);
}

test("Migration Module 6: hàm admin chạy SECURITY DEFINER, search_path rỗng và tự kiểm tra Platform Admin", async () => {
  const sql = await read(MIGRATION);
  for (const [name] of ADMIN_FUNCTIONS) {
    const body = functionBody(sql, name);
    assert.match(body, /SECURITY DEFINER/, `${name} phải là SECURITY DEFINER`);
    assert.match(body, /SET search_path = ''/, `${name} phải đặt search_path rỗng`);
    if (name !== "current_user_is_platform_admin") {
      assert.match(body, /PERFORM private\.require_platform_admin\(\);/, `${name} phải tự kiểm tra Platform Admin`);
    }
  }
});

test("Migration Module 6: quyền thực thi chỉ cho người dùng đã đăng nhập, không cấp quyền ghi", async () => {
  const sql = await read(MIGRATION);
  for (const [name, args] of ADMIN_FUNCTIONS) {
    const signature = `public.${name}${args}`;
    assert.ok(sql.includes(`REVOKE ALL ON FUNCTION ${signature} FROM PUBLIC, anon, authenticated, service_role;`), `thiếu REVOKE cho ${signature}`);
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION ${signature} TO authenticated;`), `thiếu GRANT cho ${signature}`);
  }
  assert.doesNotMatch(sql, /GRANT[^;]*\bTO\b[^;]*\banon\b/i, "không được cấp quyền cho anon");
  assert.doesNotMatch(sql, /GRANT\s+(?:INSERT|UPDATE|DELETE|ALL)[^;]*\bTO\b[^;]*\bauthenticated\b/i, "không được cấp quyền ghi cho authenticated");
  assert.match(sql, /ALTER TABLE public\.platform_admin_access_logs ENABLE ROW LEVEL SECURITY;/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.platform_admin_access_logs FROM PUBLIC, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /CREATE POLICY[^;]*platform_admin_access_logs/i, "nhật ký truy cập không có chính sách RLS, chỉ hàm definer truy cập");
});

test("Migration Module 6: bảo vệ Platform Admin cuối cùng và dùng cú pháp SQL hợp lệ", async () => {
  const sql = await read(MIGRATION);
  assert.match(sql, /BEFORE DELETE ON public\.platform_admins/);
  assert.match(sql, /BEFORE TRUNCATE ON public\.platform_admins/);
  assert.match(sql, /Cannot remove the last Platform Admin/);
  // COALESCE, LEAST, GREATEST, NULLIF, POSITION là cú pháp đặc biệt: gắn tiền tố schema sẽ làm hàm hỏng.
  assert.doesNotMatch(sql, /pg_catalog\.(?:coalesce|least|greatest|nullif|position)\(/i);
});

test("Mọi trang /admin kiểm tra Platform Admin ở phía máy chủ với đúng đường dẫn của nó", async () => {
  const pages = {
    "src/app/admin/page.tsx": '"/admin"',
    "src/app/admin/users/page.tsx": '"/admin/users"',
    "src/app/admin/workspaces/page.tsx": '"/admin/workspaces"',
    "src/app/admin/workspaces/[workspaceId]/page.tsx": "`/admin/workspaces/${workspaceId}`",
    "src/app/admin/notifications/page.tsx": '"/admin/notifications"',
    "src/app/admin/settings/page.tsx": '"/admin/settings"',
    "src/app/admin/logs/page.tsx": '"/admin/logs"',
    "src/app/admin/profile/page.tsx": '"/admin/profile"',
    "src/app/admin/audit/page.tsx": '"/admin/audit"',
    "src/app/admin/access-log/page.tsx": '"/admin/access-log"',
  };
  for (const [file, nextPath] of Object.entries(pages)) {
    const source = await read(file);
    assert.ok(source.includes(`requirePlatformAdmin(${nextPath})`), `${file} phải gọi requirePlatformAdmin(${nextPath})`);
    assert.match(source, /robots: \{ index: false, follow: false \}/, `${file} phải noindex`);
    const loading = await read(file.replace("page.tsx", "loading.tsx"));
    assert.match(loading, /<AdminLoading/, `${file} thiếu màn hình chờ riêng`);
  }
  const guard = await read("src/lib/admin/platform-admin.ts");
  assert.match(guard, /supabase\.rpc\("current_user_is_platform_admin"\)/);
  assert.match(guard, /redirect\(`\/admin\/login\?next=\$\{encodeURIComponent\(nextPath\)\}`\)/);
  assert.match(guard, /if \(error \|\| isAdmin !== true\) notFound\(\);/);
});

test("Các thao tác Admin dùng Server Actions, service role và xác minh phiên Admin riêng", async () => {
  const actions = await read("src/app/admin/actions.ts");
  assert.match(actions, /"use server"/);
  assert.match(actions, /createSupabaseAdminServerClient/);
  assert.match(actions, /current_user_is_platform_admin/);
  assert.match(actions, /createSupabaseServiceRoleClient/);
  assert.match(actions, /platform_admin_action_logs/);
  assert.match(actions, /adminSignOutAction/);
  assert.match(actions, /adminSetWorkspaceArchivedAction/);
  assert.match(actions, /adminCreateSystemNotificationAction/);
  assert.match(actions, /adminUpsertSettingAction/);

  const files = [...(await walk(path.join(root, "src/app/admin"))), ...(await walk(path.join(root, "src/components/admin")))]
    .filter((file) => /\.(ts|tsx)$/.test(file));
  assert.ok(files.length >= 15);
  const login = await read("src/components/admin/admin-login-form.tsx");
  assert.match(login, /fetch\("\/api\/admin\/auth\/login"/);
  assert.match(login, /credentials:\s*"same-origin"/);
  assert.doesNotMatch(login, /createSupabaseAdminBrowserClient/);

  const adminLoginRoute = await read("src/app/api/admin/auth/login/route.ts");
  assert.match(adminLoginRoute, /createSupabaseAdminServerClient/);
  assert.match(adminLoginRoute, /signInWithPassword/);
  assert.match(adminLoginRoute, /current_user_is_platform_admin/);
  assert.match(adminLoginRoute, /signOut/);
  const detail = await read("src/app/admin/workspaces/[workspaceId]/page.tsx");
  assert.match(detail, /rpc\("admin_open_workspace"/);
  assert.match(detail, /rpc\("admin_list_workspace_invitations"/);
  assert.doesNotMatch(detail, /rpc\("list_workspace_invitations"/, "danh sách lời mời phải dùng bản đã che email");
});

test("Giao diện Admin có shell riêng; User Portal không hiển thị mục quản trị", async () => {
  const shell = await read("src/components/admin/admin-shell.tsx");
  assert.match(shell, /OBSIDIAN/);
  assert.match(shell, /sidebarNav/);
  assert.match(shell, /\/admin\/users/);
  assert.match(shell, /\/admin\/notifications/);
  assert.match(shell, /\/admin\/settings/);
  assert.match(shell, /\/admin\/logs/);
  assert.doesNotMatch(shell, /PrivateTopbar/);

  const topbar = await read("src/components/private/private-topbar.tsx");
  assert.doesNotMatch(topbar, /AdminNavLink|href="\/admin"|Quản trị/);
  assert.match(topbar, /href="\/overview"/);
  assert.match(topbar, /href="\/workspace"/);
  assert.match(topbar, /href="\/notifications"/);
  assert.match(topbar, /href="\/profile"/);

  const detail = await read("src/app/admin/workspaces/[workspaceId]/page.tsx");
  assert.match(detail, /Email người được mời được che một phần/);
  assert.doesNotMatch(detail, /email_normalized|token/i);
});
