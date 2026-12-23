import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AdminPager, AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import {
  ADMIN_PAGE_SIZE,
  auditActionLabel,
  auditMetadataSummary,
  formatAdminDate,
  pageOffset,
  parsePage,
  requirePlatformAdmin,
} from "@/lib/admin/platform-admin";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Nhật ký kiểm toán (quản trị)",
  robots: { index: false, follow: false },
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

type AuditRow = {
  id: string;
  workspace_id: string;
  workspace_name: string;
  action: string;
  created_at: string;
  actor_display_name: string | null;
  target_display_name: string | null;
  metadata: unknown;
  total_count: number;
};

export default async function AdminAuditPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const { supabase, user } = await requirePlatformAdmin("/admin/audit");
  const page = parsePage(params.page);

  const { data, error } = await supabase.rpc("admin_list_audit_logs", {
    p_workspace_id: null,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(page),
  });
  const rows = (Array.isArray(data) ? data : []) as AuditRow[];
  const total = rows[0]?.total_count ?? 0;

  return (
    <AdminShell
      section="audit"
      userId={user.id}
      email={user.email ?? null}
      title="Nhật ký kiểm toán."
      description="Các thay đổi quan trọng trên mọi Workspace, mới nhất ở trên cùng."
    >
      {error ? (
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Không tải được nhật ký kiểm toán. Kiểm tra migration Module 6 và hàm admin_list_audit_logs.",
            "Không tải được nhật ký kiểm toán lúc này. Hãy tải lại trang sau ít phút.",
          )}
        </p>
      ) : rows.length === 0 ? (
        <p className={styles.empty}>Chưa có sự kiện kiểm toán nào.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Workspace</th><th scope="col">Sự kiện</th><th scope="col">Chi tiết</th>
                <th scope="col">Người thực hiện</th><th scope="col">Lúc</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td><Link className="text-link" href={`/admin/workspaces/${row.workspace_id}`}>{row.workspace_name}</Link></td>
                  <td>{auditActionLabel(row.action)}</td>
                  <td className={styles.cellMuted}>
                    {auditMetadataSummary(row.action, row.metadata)}
                    {row.target_display_name ? ` · Đối tượng: ${row.target_display_name}` : ""}
                  </td>
                  <td>{row.actor_display_name ?? <span className={styles.cellMuted}>Thành viên cũ</span>}</td>
                  <td className={styles.cellMuted}>{formatAdminDate(row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!error && rows.length > 0 && <AdminPager basePath="/admin/audit" page={page} pageSize={ADMIN_PAGE_SIZE} total={total} />}
    </AdminShell>
  );
}
