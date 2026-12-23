import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { adminRequestOwnPasswordResetAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Hồ sơ Admin", robots: { index: false, follow: false } };
type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminProfilePage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/profile");
  return (
    <AdminShell section="settings" userId={user.id} email={user.email ?? null} title="Hồ sơ quản trị." description="Thông tin tài khoản được cấp quyền Platform Admin. Hồ sơ Admin sử dụng phiên xác thực độc lập với User Portal.">
      {params.status && <p className={`auth-feedback auth-feedback--${params.status === "reset-sent" ? "success" : "error"}`} role="status">{params.status === "reset-sent" ? "Đã gửi hướng dẫn đổi mật khẩu tới email quản trị." : "Không thể gửi hướng dẫn đổi mật khẩu."}</p>}
      <section className={styles.adminFormCard}>
        <h2>Thông tin tài khoản</h2>
        <dl className={styles.detailGrid}>
          <div><dt>Email Admin</dt><dd>{user.email ?? "Không có email"}</dd></div>
          <div><dt>ID</dt><dd>{user.id}</dd></div>
          <div><dt>Role nền tảng</dt><dd><span className={`${styles.chip} ${styles.chipRole}`}>PLATFORM ADMIN</span></dd></div>
          <div><dt>Email xác minh</dt><dd>{user.email_confirmed_at ? "Đã xác minh" : "Chưa xác minh"}</dd></div>
          <div><dt>Tài khoản tạo lúc</dt><dd>{formatAdminDate(user.created_at)}</dd></div>
        </dl>
      </section>
      <section className={styles.adminFormCard}>
        <h2>Bảo mật tài khoản</h2>
        <p className={styles.tableNote}>Gửi liên kết đặt lại mật khẩu tới email Admin. Liên kết được xử lý bởi Supabase Auth.</p>
        <form action={adminRequestOwnPasswordResetAction}><button className="button button--light" type="submit">Gửi liên kết đổi mật khẩu</button></form>
      </section>
    </AdminShell>
  );
}
