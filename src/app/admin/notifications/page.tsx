import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { adminCreateSystemNotificationAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Thông báo hệ thống", robots: { index: false, follow: false } };
type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminNotificationsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/notifications");
  const service = createSupabaseServiceRoleClient();
  if (!service) return <AdminShell section="notifications" userId={user.id} email={user.email ?? null} title="Thông báo hệ thống." description="Gửi thông báo đến người dùng."><p className="auth-feedback auth-feedback--error">Thiếu cấu hình service role.</p></AdminShell>;

  const [{ data: notifications }, { data: users }] = await Promise.all([
    service.from("system_notifications").select("id,title,content,target_user_id,is_system,created_at").order("created_at",{ascending:false}).limit(50),
    service.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);
  const names = new Map((users?.users ?? []).map((item) => [item.id, item.email ?? item.id]));

  return (
    <AdminShell section="notifications" userId={user.id} email={user.email ?? null} title="Thông báo hệ thống." description="Phát thông báo toàn hệ thống hoặc gửi riêng cho một tài khoản. Người dùng chỉ thấy thông báo được gửi toàn hệ thống hoặc nhắm đến chính họ.">
      {params.status && <p className={`auth-feedback auth-feedback--${params.status === "created" ? "success" : "error"}`} role="status">{params.status === "created" ? "Đã gửi thông báo." : "Không thể hoàn tất thao tác thông báo."}</p>}
      <section className={styles.adminFormCard}>
        <h2>Tạo thông báo mới</h2>
        <form className="auth-form" action={adminCreateSystemNotificationAction}>
          <label className="auth-field"><span>Tiêu đề</span><input name="title" maxLength={120} required placeholder="Thông báo bảo trì hệ thống"/></label>
          <label className="auth-field"><span>Nội dung</span><textarea name="content" rows={4} maxLength={1000} required placeholder="Nhập nội dung thông báo..."/></label>
          <label className="auth-field"><span>Người nhận</span>
            <select name="target_user_id" defaultValue="">
              <option value="">Toàn bộ người dùng</option>
              {(users?.users ?? []).map((item) => <option key={item.id} value={item.id}>{item.email ?? item.id}</option>)}
            </select>
          </label>
          <button className="button button--light" type="submit">Phát thông báo</button>
        </form>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionTitleRow}><h2>Thông báo gần đây</h2><span>{notifications?.length ?? 0} mục</span></div>
        <div className={styles.tableWrap}>
          <table className={styles.table}><thead><tr><th>Tiêu đề</th><th>Người nhận</th><th>Thời gian</th></tr></thead>
            <tbody>{(notifications ?? []).map((item) => <tr key={item.id}><td><strong>{item.title}</strong><br/><span className={styles.cellMuted}>{item.content}</span></td><td>{item.target_user_id ? (names.get(item.target_user_id) ?? item.target_user_id) : "Toàn hệ thống"}</td><td>{formatAdminDate(item.created_at)}</td></tr>)}
              {!notifications?.length && <tr><td colSpan={3}><div className={styles.empty}>Chưa có thông báo hệ thống.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
