import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AdminPager, AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { ADMIN_PAGE_SIZE, formatAdminDate, pageOffset, parsePage, requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { devHint } from "@/lib/supabase/local";
import { adminSetWorkspaceArchivedAction } from "@/app/admin/actions";

export const metadata: Metadata = {
  title: "Workspace toàn nền tảng",
  robots: { index: false, follow: false },
};

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

type WorkspaceRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  created_at: string;
  member_count: number;
  total_count: number;
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const WORKSPACE_STATUS_MESSAGES: Record<string, string> = {
  "workspace-archived": "Đã lưu trữ Workspace và ghi nhật ký quản trị.",
  "workspace-restored": "Đã khôi phục Workspace và ghi nhật ký quản trị.",
  "audit-error": "Không ghi được nhật ký yêu cầu. Workspace chưa bị thay đổi.",
  "audit-warning": "Workspace đã được cập nhật nhưng không ghi được nhật ký kết quả. Nhật ký yêu cầu ban đầu vẫn được lưu.",
  "archive-error": "Không thể lưu trữ Workspace.",
  "restore-error": "Không thể khôi phục Workspace.",
  "archive-confirm-required": "Chưa xác nhận lưu trữ. Hãy nhập chính xác LUU_TRU. Workspace chưa bị thay đổi.",
  "restore-confirm-required": "Chưa xác nhận khôi phục. Hãy nhập chính xác KHOI_PHUC. Workspace chưa bị thay đổi.",
  invalid: "Dữ liệu thao tác không hợp lệ.",
};

export default async function AdminWorkspacesPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const { supabase, user } = await requirePlatformAdmin("/admin/workspaces");

  const search = (first(params.q) ?? "").trim().slice(0, 100);
  const statusParam = first(params.status);
  const status = statusParam === "active" || statusParam === "archived" ? statusParam : undefined;
  const page = parsePage(params.page);

  const { data, error } = await supabase.rpc("admin_list_workspaces", {
    p_search: search || null,
    p_status: status ?? null,
    p_limit: ADMIN_PAGE_SIZE,
    p_offset: pageOffset(page),
  });
  const rows = (Array.isArray(data) ? data : []) as WorkspaceRow[];
  const total = rows[0]?.total_count ?? 0;
  const statusKey = first(params.status);
  const statusMessage = statusKey ? WORKSPACE_STATUS_MESSAGES[statusKey] ?? "Không thể hoàn tất thao tác." : null;
  const statusSucceeded = statusKey === "workspace-archived" || statusKey === "workspace-restored" || statusKey === "audit-warning";

  return (
    <AdminShell
      section="workspaces"
      userId={user.id}
      email={user.email ?? null}
      title="Workspace toàn nền tảng."
      description="Danh sách mọi Workspace, kể cả những Workspace bạn không phải thành viên."
    >
      <form className={styles.filters} method="get" action="/admin/workspaces" role="search">
        <label className={styles.field}>
          <span>Tìm theo tên hoặc slug</span>
          <input name="q" defaultValue={search} maxLength={100} placeholder="Ví dụ: studio" />
        </label>
        <label className={styles.field}>
          <span>Trạng thái</span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">Tất cả</option>
            <option value="active">Đang hoạt động</option>
            <option value="archived">Đã lưu trữ</option>
          </select>
        </label>
        <button className="button button--light" type="submit">Lọc<PendingMark /></button>
        {(search || status) && <Link className={styles.back} href="/admin/workspaces">Xóa bộ lọc</Link>}
      </form>

      {statusMessage && <p className={`auth-feedback auth-feedback--${statusSucceeded ? "success" : "error"}`} role={statusSucceeded ? "status" : "alert"}>{statusMessage}</p>}
      {error ? (
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Không tải được danh sách Workspace. Kiểm tra migration Module 6 và hàm admin_list_workspaces.",
            "Không tải được danh sách Workspace lúc này. Hãy tải lại trang sau ít phút.",
          )}
        </p>
      ) : rows.length === 0 ? (
        <p className={styles.empty}>Không có Workspace nào khớp bộ lọc.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Workspace</th>
                <th scope="col">Slug</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" className={styles.num}>Thành viên</th>
                <th scope="col">Tạo lúc</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td><Link className="text-link" href={`/admin/workspaces/${row.id}`}>{row.name}</Link></td>
                  <td className={styles.cellMuted}>/{row.slug}</td>
                  <td>
                    <span className={row.status === "active" ? `${styles.chip} ${styles.chipActive}` : `${styles.chip} ${styles.chipArchived}`}>
                      {row.status === "active" ? "Đang hoạt động" : "Đã lưu trữ"}
                    </span>
                  </td>
                  <td className={styles.num}>{row.member_count}</td>
                  <td className={styles.cellMuted}>{formatAdminDate(row.created_at)}</td>
                  <td>
                    <details className={styles.deleteDetails}>
                      <summary className={`${styles.actionButton} ${row.status === "active" ? styles.dangerButton : ""}`}>
                        {row.status === "active" ? "Lưu trữ" : "Khôi phục"}
                      </summary>
                      <div className={styles.deleteConfirm}>
                        <p>
                          <strong>{row.status === "active" ? "Lưu trữ Workspace này?" : "Khôi phục Workspace này?"}</strong>
                          {row.status === "active"
                            ? "Workspace sẽ chuyển sang trạng thái lưu trữ. Các lời mời đang chờ sẽ bị thu hồi; khôi phục Workspace không tự mở lại các lời mời đã bị thu hồi."
                            : "Workspace sẽ được đưa về trạng thái hoạt động. Các lời mời đã bị thu hồi trước đó vẫn giữ nguyên trạng thái."}
                          Hãy nhập <code>{row.status === "active" ? "LUU_TRU" : "KHOI_PHUC"}</code> để xác nhận.
                        </p>
                        <form action={adminSetWorkspaceArchivedAction}>
                          <input type="hidden" name="workspace_id" value={row.id}/>
                          <input type="hidden" name="operation" value={row.status === "active" ? "archive" : "restore"}/>
                          <label>Nhập mã xác nhận<input name="confirmation" type="text" autoComplete="off" spellCheck={false} pattern={row.status === "active" ? "LUU_TRU" : "KHOI_PHUC"} required /></label>
                          <button type="submit" className={`${styles.actionButton} ${row.status === "active" ? styles.dangerButton : ""}`}>
                            Xác nhận {row.status === "active" ? "lưu trữ" : "khôi phục"}<PendingMark />
                          </button>
                        </form>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!error && rows.length > 0 && (
        <AdminPager basePath="/admin/workspaces" params={{ q: search, status }} page={page} pageSize={ADMIN_PAGE_SIZE} total={total} />
      )}
    </AdminShell>
  );
}
