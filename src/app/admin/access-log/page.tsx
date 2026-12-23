import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AdminPager, AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { ADMIN_PAGE_SIZE, formatAdminDate, pageOffset, parsePage, requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Nhật ký truy cập (quản trị)",
  robots: { index: false, follow: false },
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

type AccessRow = {
  id: number;
  admin_display_name: string | null;
  workspace_id: string | null;
  workspace_name: string | null;
  action: string;
  created_at: string;
  total_count: number;
};

export default async function AdminAccessLogPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const { supabase, user } = await requirePlatformAdmin("/admin/access-log");
  const page = parsePage(params.page);

  const { data, error } = await supabase.rpc("admin_list_access_logs", {
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(page),
  });
  const rows = (Array.isArray(data) ? data : []) as AccessRow[];
  const total = rows[0]?.total_count ?? 0;

  return (
    <AdminShell
      section="access"
      userId={user.id}
      email={user.email ?? null}
      title="Nhật ký truy cập."
      description="Mỗi lần một Platform Admin mở Workspace đều được ghi lại để các quản trị viên cùng giám sát."
    >
      {error ? (
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Không tải được nhật ký truy cập. Kiểm tra migration Module 6 và hàm admin_list_access_logs.",
            "Không tải được nhật ký truy cập lúc này. Hãy tải lại trang sau ít phút.",
          )}
        </p>
      ) : rows.length === 0 ? (
        <p className={styles.empty}>Chưa có lượt truy cập nào được ghi nhận.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th scope="col">Quản trị viên</th><th scope="col">Hành động</th><th scope="col">Workspace</th><th scope="col">Lúc</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.admin_display_name ?? <span className={styles.cellMuted}>Tài khoản đã xóa</span>}</td>
                  <td>Mở Workspace</td>
                  <td>
                    {row.workspace_id && row.workspace_name ? (
                      <Link className="text-link" href={`/admin/workspaces/${row.workspace_id}`}>{row.workspace_name}</Link>
                    ) : (
                      <span className={styles.cellMuted}>Workspace đã bị xóa</span>
                    )}
                  </td>
                  <td className={styles.cellMuted}>{formatAdminDate(row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!error && rows.length > 0 && <AdminPager basePath="/admin/access-log" page={page} pageSize={ADMIN_PAGE_SIZE} total={total} />}
    </AdminShell>
  );
}
