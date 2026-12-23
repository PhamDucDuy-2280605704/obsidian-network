import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { isUserBanActive } from "@/lib/admin/user-status";
import { adminDeleteUserAction, adminSendPasswordResetAction, adminSetUserAdminAction, adminUpdateUserStatusAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Quản lý người dùng", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ status?: string; q?: string }> };

const statusCopy: Record<string, string> = {
  locked: "Đã khóa tài khoản.", unlocked: "Đã mở khóa tài khoản.", "role-updated": "Đã cập nhật quyền quản trị.",
  deleted: "Đã xóa tài khoản.", "reset-sent": "Đã gửi hướng dẫn đặt lại mật khẩu nếu email tồn tại.",
  "cannot-lock-self": "Không thể tự khóa tài khoản Admin đang sử dụng.", "cannot-demote-self": "Không thể tự thu hồi quyền Admin đang sử dụng.",
  "cannot-delete-self": "Không thể tự xóa tài khoản Admin đang sử dụng.",
};

export default async function AdminUsersPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/users");
  const service = createSupabaseServiceRoleClient();
  if (!service) return <AdminShell section="users" userId={user.id} email={user.email ?? null} title="Người dùng" description="Quản lý tài khoản và quyền truy cập toàn nền tảng."><p className="auth-feedback auth-feedback--error">Thiếu SUPABASE_SERVICE_ROLE_KEY phía máy chủ.</p></AdminShell>;

  const { data: authData, error } = await service.auth.admin.listUsers({ page: 1, perPage: 200 });
  const allUsers = authData?.users ?? [];
  const userIds = allUsers.map((item) => item.id);
  const [{ data: profiles }, { data: adminRows }] = userIds.length
    ? await Promise.all([
        service.from("profiles").select("id,display_name").in("id", userIds),
        service.from("platform_admins").select("user_id").in("user_id", userIds),
      ])
    : [{ data: [] as Array<{ id: string; display_name: string }> }, { data: [] as Array<{ user_id: string }> }];
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));
  const adminIds = new Set((adminRows ?? []).map((row) => row.user_id));
  const query = (params.q ?? "").trim().toLowerCase();
  const filtered = allUsers.filter((item) => !query || (item.email ?? "").toLowerCase().includes(query) || String(profileById.get(item.id) ?? "").toLowerCase().includes(query));

  return (
    <AdminShell section="users" userId={user.id} email={user.email ?? null} title="Quản lý người dùng." description="Theo dõi trạng thái tài khoản, khóa/mở khóa và quản lý quyền Platform Admin. Các thao tác được ghi vào nhật ký quản trị.">
      {params.status && <p className="auth-feedback auth-feedback--success" role="status">{statusCopy[params.status] ?? "Đã xử lý yêu cầu."}</p>}
      {error && <p className="auth-feedback auth-feedback--error" role="alert">Không thể đọc danh sách Auth Users. Kiểm tra service role.</p>}
      <form className={styles.filters} action="/admin/users">
        <label className={styles.field}>Tìm theo email hoặc tên<input name="q" defaultValue={params.q ?? ""} placeholder="email@example.com"/></label>
        <button className="button button--light button--small" type="submit">Tìm kiếm</button>
      </form>
      <section className={styles.section}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Tài khoản</th><th>Phân quyền</th><th>Trạng thái</th><th>Ngày tạo</th><th>Thao tác</th></tr></thead>
            <tbody>
              {filtered.map((item) => {
                const isAdmin = adminIds.has(item.id);
                const locked = isUserBanActive(item.banned_until);
                return (
                  <tr key={item.id}>
                    <td><strong>{profileById.get(item.id) ?? "Chưa có tên"}</strong><br/><span className={styles.cellMuted}>{item.email ?? item.id}</span></td>
                    <td><span className={`${styles.chip} ${styles.chipRole}`}>{isAdmin ? "ADMIN" : "USER"}</span></td>
                    <td><span className={`${styles.chip} ${locked ? styles.chipArchived : styles.chipActive}`}>{locked ? "LOCKED" : "ACTIVE"}</span></td>
                    <td>{new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(item.created_at))}</td>
                    <td>
                      <div className={styles.userActions}>
                        <form action={adminUpdateUserStatusAction}>
                          <input type="hidden" name="target_user_id" value={item.id}/>
                          <input type="hidden" name="status" value={locked ? "active" : "locked"}/>
                          <button type="submit" className={styles.actionButton}>{locked ? "Mở khóa" : "Khóa"}</button>
                        </form>
                        <form action={adminSetUserAdminAction}>
                          <input type="hidden" name="target_user_id" value={item.id}/>
                          <input type="hidden" name="make_admin" value={isAdmin ? "no" : "yes"}/>
                          <button type="submit" className={styles.actionButton}>{isAdmin ? "Thu hồi Admin" : "Cấp Admin"}</button>
                        </form>
                        <form action={adminSendPasswordResetAction}>
                          <input type="hidden" name="email" value={item.email ?? ""}/>
                          <button type="submit" className={styles.actionButton}>Gửi reset mật khẩu</button>
                        </form>
                        <form action={adminDeleteUserAction}>
                          <input type="hidden" name="target_user_id" value={item.id}/>
                          <button type="submit" className={`${styles.actionButton} ${styles.dangerButton}`}>Xóa</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan={5}><div className={styles.empty}>Không tìm thấy tài khoản phù hợp.</div></td></tr>}
            </tbody>
          </table>
        </div>
        <p className={styles.tableNote}>Tài khoản có quan hệ Workspace được bảo vệ bởi foreign key; thao tác xóa có thể bị từ chối cho đến khi xử lý membership và quyền Owner một cách an toàn.</p>
      </section>
    </AdminShell>
  );
}
