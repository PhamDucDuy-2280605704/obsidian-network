import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { formatAdminDate, requirePlatformAdmin } from "@/lib/admin/platform-admin";
import { adminActivityActorLabel, adminActivityLabel, adminActivityTargetLabel } from "@/lib/admin/activity";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Quản trị nền tảng",
  robots: { index: false, follow: false },
};

type Overview = {
  workspaces_total: number;
  workspaces_active: number;
  workspaces_archived: number;
  memberships_total: number;
  pending_invitations: number;
  audit_events_7d: number;
  platform_admins: number;
};

type ManagementOverview = {
  users_total: number;
  system_notifications_total: number;
  admin_actions_total: number;
};

export default async function AdminOverviewPage() {
  await connection();
  const { supabase, user } = await requirePlatformAdmin("/admin");

  const service = createSupabaseServiceRoleClient();
  const [{ data, error }, { data: managementData, error: managementError }, { data: recentLogs, error: recentLogsError }] = await Promise.all([
    supabase.rpc("admin_platform_overview"),
    supabase.rpc("admin_management_overview"),
    service
      ? service.from("platform_admin_action_logs").select("id,actor_admin_id,action,target_user_id,detail,created_at").order("created_at", { ascending: false }).limit(8)
      : Promise.resolve({ data: null, error: new Error("Admin service role is not configured") }),
  ]);
  const overview = (Array.isArray(data) ? data[0] : null) as Overview | null;
  const management = (Array.isArray(managementData) ? managementData[0] : null) as ManagementOverview | null;

  const stats: ReadonlyArray<{ label: string; value: number; hint: string }> = overview
    ? [
        { label: "Tổng Workspace", value: overview.workspaces_total, hint: "trên toàn nền tảng" },
        { label: "Đang hoạt động", value: overview.workspaces_active, hint: "có thể cộng tác" },
        { label: "Đã lưu trữ", value: overview.workspaces_archived, hint: "chỉ xem hoặc khôi phục" },
        { label: "Thành viên (membership)", value: overview.memberships_total, hint: "tổng số liên kết thành viên" },
        { label: "Lời mời đang chờ", value: overview.pending_invitations, hint: "chưa chấp nhận và chưa hết hạn" },
        { label: "Sự kiện 7 ngày qua", value: overview.audit_events_7d, hint: "trong nhật ký kiểm toán" },
        { label: "Platform Admin", value: overview.platform_admins, hint: "tài khoản quản trị nền tảng" },
        ...(management ? [
          { label: "Tổng User", value: management.users_total, hint: "tài khoản Auth toàn hệ thống" },
          { label: "Thông báo hệ thống", value: management.system_notifications_total, hint: "broadcast và thông báo riêng" },
          { label: "Thao tác Admin", value: management.admin_actions_total, hint: "nhật ký quản trị đã ghi" },
        ] : []),
      ]
    : [];

  return (
    <AdminShell
      section="overview"
      userId={user.id}
      email={user.email ?? null}
      title="Quản trị nền tảng."
      description="Quản lý và theo dõi tài khoản, Workspace, thông báo hệ thống và hoạt động quản trị."
    >
      {error || !overview ? (
        <p className="auth-feedback auth-feedback--error" role="alert">
          {devHint(
            "Không tải được số liệu quản trị. Kiểm tra migration Module 6 và quyền thực thi hàm admin_platform_overview.",
            "Không tải được số liệu quản trị lúc này. Hãy tải lại trang sau ít phút.",
          )}
        </p>
      ) : (
        <ul className={styles.stats} aria-label="Số liệu toàn nền tảng">
          {stats.map((stat) => (
            <li key={stat.label} className={styles.stat}>
              <span className={styles.statLabel}>{stat.label}</span>
              <span className={styles.statValue}>{stat.value}</span>
              <span className={styles.statHint}>{stat.hint}</span>
            </li>
          ))}
        </ul>
      )}

      {managementError && <p className="auth-feedback auth-feedback--error" role="status">Chưa tải được các chỉ số quản lý User/Thông báo. Kiểm tra migration mới nhất.</p>}
      {overview && (
        <section className={styles.chartCard} aria-labelledby="admin-activity-title">
          <div className={styles.sectionTitleRow}><h2 id="admin-activity-title">Tình hình Workspace</h2><span>Trạng thái hiện tại</span></div>
          {[
            { label: "Đang hoạt động", value: overview.workspaces_active },
            { label: "Đã lưu trữ", value: overview.workspaces_archived },
            { label: "Lời mời đang chờ", value: overview.pending_invitations },
            { label: "Sự kiện kiểm toán · 7 ngày", value: overview.audit_events_7d },
          ].map((item) => {
            const max = Math.max(overview.workspaces_total, overview.pending_invitations, overview.audit_events_7d, 1);
            const width = Math.min(100, Math.round((item.value / max) * 100));
            return <div className={styles.chartRow} key={item.label}>
              <span>{item.label}</span><div className={styles.chartTrack}><i style={{ width: `${width}%` }} /></div><strong>{item.value}</strong>
            </div>;
          })}
        </section>
      )}
      <section className={styles.recentActivity} aria-labelledby="admin-recent-title">
        <div className={styles.sectionTitleRow}><h2 id="admin-recent-title">Hoạt động quản trị gần đây</h2><Link className={styles.back} href="/admin/logs">Xem toàn bộ nhật ký →</Link></div>
        {recentLogsError ? <p className={styles.empty}>Nhật ký gần đây chưa khả dụng. Hãy cấu hình service role phía máy chủ.</p> : (
          <div className={styles.recentList}>
            {(recentLogs ?? []).map((item) => (
              <article className={styles.recentItem} key={item.id}>
                <span className={styles.recentDot} aria-hidden="true"/>
                <div><strong>{adminActivityLabel(item.action)}</strong><small>{adminActivityActorLabel(item.actor_admin_id)}{item.target_user_id ? " · " + adminActivityTargetLabel(item.target_user_id) : ""}</small></div>
                <time dateTime={item.created_at}>{formatAdminDate(item.created_at)}</time>
              </article>
            ))}
            {!recentLogs?.length && <p className={styles.empty}>Chưa ghi nhận thao tác quản trị nào.</p>}
          </div>
        )}
      </section>
      <div className={styles.tiles}>
        <Link className={styles.tile} href="/admin/users"><span className={styles.tileTitle}>Quản lý người dùng</span><span className={styles.tileText}>Trạng thái, khóa/mở khóa, cấp quyền Admin và bảo mật tài khoản.</span></Link>
        <Link className={styles.tile} href="/admin/workspaces"><span className={styles.tileTitle}>Danh sách Workspace</span><span className={styles.tileText}>Tìm kiếm, lọc theo trạng thái và mở Workspace ở chế độ chỉ đọc.</span></Link>
        <Link className={styles.tile} href="/admin/notifications"><span className={styles.tileTitle}>Thông báo hệ thống</span><span className={styles.tileText}>Phát thông báo toàn nền tảng hoặc gửi riêng đến một người dùng.</span></Link>
        <Link className={styles.tile} href="/admin/settings"><span className={styles.tileTitle}>Cấu hình hệ thống</span><span className={styles.tileText}>Quản lý các giá trị cấu hình JSON phía máy chủ.</span></Link>
        <Link className={styles.tile} href="/admin/logs"><span className={styles.tileTitle}>Nhật ký quản trị</span><span className={styles.tileText}>Theo dõi thao tác Admin và lịch sử truy cập Workspace.</span></Link>
        <Link className={styles.tile} href="/admin/profile"><span className={styles.tileTitle}>Hồ sơ Admin</span><span className={styles.tileText}>Thông tin tài khoản quản trị và bảo mật phiên riêng.</span></Link>
      </div>
    </AdminShell>
  );
}
