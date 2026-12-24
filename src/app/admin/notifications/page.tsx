import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import {
  adminCreateSystemNotificationAction,
  adminDeleteSystemNotificationAction,
} from "@/app/admin/actions";

export const metadata: Metadata = { title: "Thông báo hệ thống", robots: { index: false, follow: false } };
type Props = { searchParams: Promise<{ status?: string }> };

const STATUS_MESSAGES: Record<string, { tone: "success" | "error"; message: string }> = {
  created: { tone: "success", message: "Đã phát thông báo." },
  deleted: { tone: "success", message: "Đã xóa thông báo khỏi hộp thư người nhận." },
  invalid: { tone: "error", message: "Dữ liệu thông báo không hợp lệ." },
  "not-found": { tone: "error", message: "Thông báo không còn tồn tại hoặc đã được xóa." },
  "create-error": { tone: "error", message: "Không thể tạo thông báo. Hãy thử lại." },
  "delete-error": { tone: "error", message: "Không thể xóa thông báo. Chưa có thay đổi nào được xác nhận." },
};

type SystemNotificationRow = {
  id: string;
  title: string;
  content: string;
  target_user_id: string | null;
  is_system: boolean;
  created_at: string;
};

export default async function AdminNotificationsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/notifications");
  const service = createSupabaseServiceRoleClient();
  if (!service) {
    return (
      <AdminShell section="notifications" userId={user.id} email={user.email ?? null} title="Thông báo hệ thống." description="Gửi thông báo đến người dùng.">
        <p className="auth-feedback auth-feedback--error">Thiếu cấu hình service role.</p>
      </AdminShell>
    );
  }

  const [{ data: notificationData, error: notificationsError }, { data: usersData, error: usersError }] = await Promise.all([
    service
      .from("system_notifications")
      .select("id,title,content,target_user_id,is_system,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    service.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);
  const notifications = (notificationData ?? []) as SystemNotificationRow[];
  const users = usersData?.users ?? [];
  const names = new Map(users.map((item) => [item.id, item.email ?? item.id]));
  const status = params.status ? STATUS_MESSAGES[params.status] : undefined;

  return (
    <AdminShell
      section="notifications"
      userId={user.id}
      email={user.email ?? null}
      title="Thông báo hệ thống."
      description="Phát thông báo toàn hệ thống hoặc gửi riêng cho một tài khoản. Người dùng chỉ thấy thông báo được gửi toàn hệ thống hoặc nhắm đến chính họ."
    >
      {status && (
        <p className={`auth-feedback auth-feedback--${status.tone}`} role="status">
          {status.message}
        </p>
      )}

      {usersError && (
        <p className="auth-feedback auth-feedback--error" role="alert">
          Không thể tải danh sách tài khoản. Tạm thời không thể chọn người nhận riêng.
        </p>
      )}
      {notificationsError && (
        <p className="auth-feedback auth-feedback--error" role="alert">
          Không thể tải danh sách thông báo hiện tại.
        </p>
      )}

      <section className={styles.adminFormCard}>
        <h2>Tạo thông báo mới</h2>
        <form className="auth-form" action={adminCreateSystemNotificationAction}>
          <label className="auth-field">
            <span>Tiêu đề</span>
            <input name="title" maxLength={120} required placeholder="Thông báo bảo trì hệ thống" />
          </label>
          <label className="auth-field">
            <span>Nội dung</span>
            <textarea name="content" rows={4} maxLength={1000} required placeholder="Nhập nội dung thông báo..." />
          </label>
          <label className="auth-field">
            <span>Người nhận</span>
            <select name="target_user_id" defaultValue="" disabled={Boolean(usersError)}>
              <option value="">Toàn bộ người dùng</option>
              {users.map((item) => (
                <option key={item.id} value={item.id}>{item.email ?? item.id}</option>
              ))}
            </select>
            <span className={styles.tableNote}>Để trống để phát cho toàn hệ thống; chọn email để gửi riêng.</span>
          </label>
          <button className="button button--light" type="submit">Phát thông báo</button>
        </form>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitleRow}>
          <h2>Thông báo gần đây</h2>
          <span>{notificationsError ? "—" : `${notifications.length} mục`}</span>
        </div>
        <p className={styles.tableNote}>Hiển thị tối đa 50 thông báo mới nhất. Xóa một thông báo sẽ gỡ thông báo đó khỏi hộp thư của mọi người nhận tương ứng.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Thông báo</th>
                <th>Người nhận</th>
                <th>Thời gian</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {notifications.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.title}</strong>
                    <br />
                    <span className={styles.cellMuted}>{item.content}</span>
                  </td>
                  <td>
                    <span>{item.target_user_id ? (names.get(item.target_user_id) ?? item.target_user_id) : "Toàn hệ thống"}</span>
                    <br />
                    <span className={styles.cellMuted}>{item.target_user_id ? "Gửi riêng" : "Phát chung"}</span>
                  </td>
                  <td>{formatAdminDate(item.created_at)}</td>
                  <td>
                    <details>
                      <summary
                        className={`${styles.actionButton} ${styles.dangerButton}`}
                        style={{ listStyle: "none", display: "inline-flex", alignItems: "center" }}
                      >
                        Xóa
                      </summary>
                      <form
                        action={adminDeleteSystemNotificationAction}
                        style={{ display: "grid", gap: 8, minWidth: 210, marginTop: 8, padding: 12, border: "1px solid rgba(244,114,182,.28)", borderRadius: 8, background: "#17131a" }}
                      >
                        <input type="hidden" name="notification_id" value={item.id} />
                        <span className={styles.tableNote}>Xác nhận xóa “{item.title}”? Thao tác này không thể hoàn tác.</span>
                        <button className={`${styles.actionButton} ${styles.dangerButton}`} type="submit">Xác nhận xóa</button>
                      </form>
                    </details>
                  </td>
                </tr>
              ))}
              {!notificationsError && notifications.length === 0 && (
                <tr>
                  <td colSpan={4}><div className={styles.empty}>Chưa có thông báo hệ thống.</div></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
