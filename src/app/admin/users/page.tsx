import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { isUserBanActive } from "@/lib/admin/user-status";
import { adminDeleteUserAction, adminSendPasswordResetAction, adminSetUserAdminAction, adminUpdateUserStatusAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Quản lý người dùng", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ status?: string; q?: string; page?: string }> };
type AuthUserRecord = {
  id: string;
  email?: string;
  banned_until?: string | null;
  created_at: string;
};
type ProfileRecord = { id: string; display_name: string | null };
type AdminRecord = { user_id: string };

const PAGE_SIZE = 50;
const AUTH_PAGE_SIZE = 200;
const MAX_AUTH_PAGES = 1000;

const statusCopy: Record<string, string> = {
  locked: "Đã khóa tài khoản.",
  unlocked: "Đã mở khóa tài khoản.",
  "role-updated": "Đã cập nhật quyền quản trị.",
  deleted: "Đã xóa tài khoản và ghi nhận nhật ký.",
  "reset-sent": "Đã gửi hướng dẫn đặt lại mật khẩu nếu email tồn tại.",
  "cannot-lock-self": "Không thể tự khóa tài khoản Admin đang sử dụng.",
  "cannot-demote-self": "Không thể tự thu hồi quyền Admin đang sử dụng.",
  "cannot-delete-self": "Không thể tự xóa tài khoản Admin đang sử dụng.",
  "delete-admin": "Hãy thu hồi quyền Platform Admin trước khi xóa tài khoản này.",
  "confirm-required": "Chưa xác nhận. Hãy nhập chính xác XOA trong bước xác nhận xóa tài khoản.",
  "status-confirm-required": "Chưa xác nhận khóa/mở tài khoản. Hãy nhập đúng KHOA hoặc MO_KHOA.",
  "role-confirm-required": "Chưa xác nhận quyền quản trị. Hãy nhập đúng CAP_ADMIN hoặc THU_HOI_ADMIN.",
  "user-not-found": "Tài khoản không còn tồn tại hoặc không thể xác minh.",
  "role-check-error": "Không thể xác minh quyền quản trị của tài khoản cần xóa. Chưa thực hiện thao tác.",
  "audit-error": "Không ghi được nhật ký yêu cầu. Thao tác chưa được thực hiện.",
  "audit-warning": "Thao tác đã chạy nhưng không ghi được nhật ký kết quả. Nhật ký yêu cầu ban đầu vẫn được lưu; hãy kiểm tra Nhật ký quản trị.",
  "delete-error": "Không thể xóa tài khoản. Có thể tài khoản còn quan hệ Workspace hoặc dữ liệu đang được bảo vệ.",
  "update-error": "Không thể cập nhật trạng thái tài khoản.",
  "role-error": "Không thể cập nhật quyền Platform Admin.",
  "reset-error": "Không thể gửi yêu cầu đặt lại mật khẩu.",
  "reset-url-config": "Thiếu WORKSPACE_APP_URL HTTPS hợp lệ. Chưa gửi email đặt lại mật khẩu.",
};

function buildPageHref(query: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/admin/users?${search}` : "/admin/users";
}

export default async function AdminUsersPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/users");
  const service = createSupabaseServiceRoleClient();
  if (!service) {
    return <AdminShell section="users" userId={user.id} email={user.email ?? null} title="Người dùng" description="Quản lý tài khoản và quyền truy cập toàn nền tảng."><p className="auth-feedback auth-feedback--error">Thiếu SUPABASE_SECRET_KEY phía máy chủ.</p></AdminShell>;
  }

  const query = (params.q ?? "").trim().slice(0, 100);
  const normalizedQuery = query.toLocaleLowerCase("vi");
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Number.isFinite(parsedPage) ? Math.max(1, Math.min(parsedPage, 100000)) : 1;

  let pageUsers: AuthUserRecord[] = [];
  let hasNextPage = false;
  let usersError = false;
  let profileSearchWarning = false;
  let searchScanLimitReached = false;

  if (normalizedQuery) {
    // Auth Admin listUsers has offset pagination but no server-side email/name filter.
    // Scan in bounded chunks and stop after collecting the requested page + one row.
    const matches: AuthUserRecord[] = [];
    let reachedEnd = false;
    for (let authPage = 1; authPage <= MAX_AUTH_PAGES; authPage += 1) {
      const { data, error } = await service.auth.admin.listUsers({ page: authPage, perPage: AUTH_PAGE_SIZE });
      if (error) {
        usersError = true;
        break;
      }
      const chunk = (data?.users ?? []) as AuthUserRecord[];
      if (chunk.length === 0) {
        reachedEnd = true;
        break;
      }

      const chunkIds = chunk.map((item) => item.id);
      const { data: chunkProfiles, error: chunkProfileError } = await service
        .from("profiles")
        .select("id,display_name")
        .in("id", chunkIds);
      if (chunkProfileError) profileSearchWarning = true;
      const names = new Map((chunkProfiles ?? []).map((profile) => [profile.id, profile.display_name ?? ""]));

      for (const item of chunk) {
        const emailMatches = (item.email ?? "").toLocaleLowerCase("vi").includes(normalizedQuery);
        const nameMatches = !chunkProfileError && (names.get(item.id) ?? "").toLocaleLowerCase("vi").includes(normalizedQuery);
        if (emailMatches || nameMatches) matches.push(item);
      }

      if (matches.length > page * PAGE_SIZE) {
        hasNextPage = true;
        break;
      }
      if (chunk.length < AUTH_PAGE_SIZE) {
        reachedEnd = true;
        break;
      }
    }
    if (!reachedEnd && !hasNextPage && !usersError) searchScanLimitReached = true;
    if (!usersError) {
      const start = (page - 1) * PAGE_SIZE;
      pageUsers = matches.slice(start, start + PAGE_SIZE);
      if (!hasNextPage) hasNextPage = matches.length > start + PAGE_SIZE;
      if (!reachedEnd && !hasNextPage && pageUsers.length === PAGE_SIZE) hasNextPage = true;
    }
  } else {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: PAGE_SIZE + 1 });
    usersError = Boolean(error);
    const users = (data?.users ?? []) as AuthUserRecord[];
    hasNextPage = users.length > PAGE_SIZE;
    pageUsers = users.slice(0, PAGE_SIZE);
  }

  const visibleIds = pageUsers.map((item) => item.id);
  let profileRows: ProfileRecord[] = [];
  let adminRows: AdminRecord[] = [];
  let profileLookupError = false;
  let adminLookupError = false;
  if (visibleIds.length > 0) {
    const [profileResult, adminResult] = await Promise.all([
      service.from("profiles").select("id,display_name").in("id", visibleIds),
      service.from("platform_admins").select("user_id").in("user_id", visibleIds),
    ]);
    profileRows = (profileResult.data ?? []) as ProfileRecord[];
    adminRows = (adminResult.data ?? []) as AdminRecord[];
    profileLookupError = Boolean(profileResult.error);
    adminLookupError = Boolean(adminResult.error);
  }

  const profileById = new Map(profileRows.map((profile) => [profile.id, profile.display_name]));
  const adminIds = new Set(adminRows.map((row) => row.user_id));
  const status = params.status ? statusCopy[params.status] : undefined;
  const statusSucceeded = ["locked", "unlocked", "role-updated", "deleted", "reset-sent"].includes(params.status ?? "");

  return (
    <AdminShell section="users" userId={user.id} email={user.email ?? null} title="Quản lý người dùng." description="Theo dõi trạng thái tài khoản, khóa/mở khóa và quản lý quyền Platform Admin. Các thao tác được ghi vào nhật ký quản trị.">
      {status && <p className={`auth-feedback auth-feedback--${statusSucceeded ? "success" : "error"}`} role={statusSucceeded ? "status" : "alert"}>{status}</p>}
      {usersError && <p className="auth-feedback auth-feedback--error" role="alert">Không thể đọc đầy đủ danh sách Auth Users. Hãy tải lại trang; không hiển thị kết quả một phần.</p>}
      {adminLookupError && <p className="auth-feedback auth-feedback--error" role="alert">Không thể xác minh danh sách Platform Admin. Các thao tác thay đổi tài khoản đã được ẩn để tránh cấp/thu hồi quyền sai.</p>}
      {(profileLookupError || profileSearchWarning) && <p className="auth-feedback auth-feedback--error" role="alert">Không thể tải đầy đủ hồ sơ tên hiển thị. Tìm kiếm theo email vẫn hoạt động; tên có thể được hiển thị là “Chưa có tên”.</p>}
      {searchScanLimitReached && <p className="auth-feedback auth-feedback--error" role="alert">Đã đạt giới hạn quét an toàn 200.000 tài khoản. Hãy thu hẹp từ khóa tìm kiếm để tiếp tục.</p>}

      <form className={styles.filters} action="/admin/users" method="get">
        <label className={styles.field}>Tìm theo email hoặc tên<input name="q" defaultValue={query} maxLength={100} placeholder="email@example.com hoặc tên hiển thị" /></label>
        <button className="button button--light button--small" type="submit">Tìm kiếm<PendingMark /></button>
        {query && <Link className={styles.pagerLink} href="/admin/users">Xóa bộ lọc</Link>}
      </form>

      <section className={styles.section}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Tài khoản</th><th>Phân quyền</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead>
            <tbody>
              {!usersError && pageUsers.map((item) => {
                const isAdmin = adminIds.has(item.id);
                const isCurrentUser = item.id === user.id;
                const locked = isUserBanActive(item.banned_until ?? null);
                return (
                  <tr key={item.id}>
                    <td><strong>{profileById.get(item.id) || "Chưa có tên"}</strong><br /><span className={styles.cellMuted}>{item.email ?? item.id}</span></td>
                    <td><span className={`${styles.chip} ${styles.chipRole}`}>{adminLookupError ? "CHƯA XÁC MINH" : isAdmin ? "ADMIN" : "USER"}</span></td>
                    <td><span className={`${styles.chip} ${locked ? styles.chipArchived : styles.chipActive}`}>{locked ? "LOCKED" : "ACTIVE"}</span></td>
                    <td>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(item.created_at))}</td>
                    <td>
                      {adminLookupError ? <span className={styles.deleteHint}>Tạm ẩn thao tác khi chưa xác minh được quyền Admin.</span> : (
                        <div className={styles.userActions}>
                          <details className={styles.deleteDetails}>
                            <summary className={`${styles.actionButton} ${locked ? "" : styles.dangerButton}`}>{locked ? "Mở khóa" : "Khóa"}</summary>
                            <div className={styles.deleteConfirm}>
                              <p>{locked ? "Xác nhận mở khóa tài khoản này." : "Xác nhận khóa tài khoản này."} Hãy nhập <code>{locked ? "MO_KHOA" : "KHOA"}</code> để tiếp tục.</p>
                              <form action={adminUpdateUserStatusAction}>
                                <input type="hidden" name="target_user_id" value={item.id} />
                                <input type="hidden" name="status" value={locked ? "active" : "locked"} />
                                <label>Nhập mã xác nhận<input name="confirmation" type="text" autoComplete="off" spellCheck={false} pattern={locked ? "MO_KHOA" : "KHOA"} required /></label>
                                <button type="submit" className={styles.actionButton}>{locked ? "Xác nhận mở khóa" : "Xác nhận khóa"}<PendingMark /></button>
                              </form>
                            </div>
                          </details>
                          {isCurrentUser && isAdmin ? (
                            <button type="button" className={styles.actionButton} disabled>Không thể tự thu hồi Admin</button>
                          ) : (
                            <details className={styles.deleteDetails}>
                              <summary className={`${styles.actionButton} ${isAdmin ? styles.dangerButton : ""}`}>{isAdmin ? "Thu hồi Admin" : "Cấp Admin"}</summary>
                              <div className={styles.deleteConfirm}>
                                <p>{isAdmin ? "Thao tác này sẽ thu hồi quyền Platform Admin của tài khoản." : "Thao tác này sẽ cấp quyền Platform Admin cấp nền tảng cho tài khoản."} Hãy nhập <code>{isAdmin ? "THU_HOI_ADMIN" : "CAP_ADMIN"}</code> để tiếp tục.</p>
                                <form action={adminSetUserAdminAction}>
                                  <input type="hidden" name="target_user_id" value={item.id} />
                                  <input type="hidden" name="make_admin" value={isAdmin ? "no" : "yes"} />
                                  <label>Nhập mã xác nhận<input name="confirmation" type="text" autoComplete="off" spellCheck={false} pattern={isAdmin ? "THU_HOI_ADMIN" : "CAP_ADMIN"} required /></label>
                                  <button type="submit" className={styles.actionButton}>{isAdmin ? "Xác nhận thu hồi Admin" : "Xác nhận cấp Admin"}<PendingMark /></button>
                                </form>
                              </div>
                            </details>
                          )}
                          <form action={adminSendPasswordResetAction}>
                            <input type="hidden" name="target_user_id" value={item.id} />
                            <button type="submit" className={styles.actionButton}>Gửi reset mật khẩu<PendingMark /></button>
                          </form>
                          {!isCurrentUser && !isAdmin ? (
                            <details className={styles.deleteDetails}>
                              <summary className={`${styles.actionButton} ${styles.dangerButton}`}>Xóa</summary>
                              <div className={styles.deleteConfirm}>
                                <p><strong>Xóa tài khoản vĩnh viễn?</strong> Thao tác này không thể hoàn tác. Hãy nhập <code>XOA</code> để xác nhận.</p>
                                <form action={adminDeleteUserAction}>
                                  <input type="hidden" name="target_user_id" value={item.id} />
                                  <label>Nhập XOA để xác nhận<input name="confirmation" type="text" autoComplete="off" spellCheck={false} pattern="XOA" required /></label>
                                  <button type="submit" className={`${styles.actionButton} ${styles.dangerButton}`}>Xác nhận xóa tài khoản<PendingMark /></button>
                                </form>
                              </div>
                            </details>
                          ) : (
                            <span className={styles.deleteHint}>{isCurrentUser ? "Không thể tự xóa tài khoản." : "Thu hồi quyền Admin trước khi xóa."}</span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!usersError && pageUsers.length === 0 && <tr><td colSpan={5}><div className={styles.empty}>{query ? "Không tìm thấy tài khoản phù hợp." : "Chưa có tài khoản ở trang này."}</div></td></tr>}
            </tbody>
          </table>
        </div>

        <div className={styles.pager}>
          <span>Trang {page} · {pageUsers.length} tài khoản đang hiển thị{query ? " · kết quả tìm trên toàn bộ Auth Users" : ""}</span>
          <span className={styles.pagerLinks}>
            <Link className={page <= 1 ? `${styles.pagerLink} ${styles.pagerDisabled}` : styles.pagerLink} href={buildPageHref(query, Math.max(1, page - 1))} aria-disabled={page <= 1}>← Trước</Link>
            <Link className={!hasNextPage ? `${styles.pagerLink} ${styles.pagerDisabled}` : styles.pagerLink} href={buildPageHref(query, page + 1)} aria-disabled={!hasNextPage}>Sau →</Link>
          </span>
        </div>
        <p className={styles.tableNote}>Hiển thị tối đa {PAGE_SIZE} tài khoản mỗi trang. Khi tìm kiếm, hệ thống quét Auth Users theo từng lô 200 tài khoản và tìm theo email hoặc tên hồ sơ; thao tác tìm kiếm chỉ đọc dữ liệu. Tài khoản có quan hệ Workspace vẫn được bảo vệ bởi foreign key khi xóa.</p>
      </section>
    </AdminShell>
  );
}
