import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { adminActivityActorLabel, adminActivityLabel, adminActivitySummary, adminActivityTargetLabel } from "@/lib/admin/activity";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

export const metadata: Metadata = { title: "Nhật ký quản trị", robots: { index: false, follow: false } };

export default async function AdminLogsPage() {
  await connection();
  const { supabase, user } = await requirePlatformAdmin("/admin/logs");
  const service = createSupabaseServiceRoleClient();
  const [{ data: adminLogs, error: adminError }, { data: accessLogs, error: accessError }] = await Promise.all([
    service ? service.from("platform_admin_action_logs").select("id,actor_admin_id,action,target_user_id,detail,created_at").order("created_at",{ascending:false}).limit(100) : Promise.resolve({data:null,error:new Error("No service role")}),
    supabase.rpc("admin_list_access_logs", { p_limit: 100, p_offset: 0 }),
  ]);
  return (
    <AdminShell section="logs" userId={user.id} email={user.email ?? null} title="Nhật ký hoạt động." description="Tập trung các thao tác quản trị tài khoản/cấu hình và lịch sử mở Workspace. Nhật ký chỉ đọc, không thể chỉnh sửa từ giao diện.">
      <nav className={styles.subnav} aria-label="Nhật ký chuyên sâu">
        <Link className={styles.subLink} href="/admin/audit">Nhật ký Workspace Audit</Link>
        <Link className={styles.subLink} href="/admin/access-log">Nhật ký truy cập Workspace</Link>
      </nav>
      {adminError && <p className="auth-feedback auth-feedback--error">Không tải được nhật ký thao tác Admin. Kiểm tra service role.</p>}
      <section className={styles.section}>
        <div className={styles.sectionTitleRow}><h2>Thao tác quản trị</h2><span>{adminLogs?.length ?? 0} mục gần nhất</span></div>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Thời gian</th><th>Admin</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết</th></tr></thead><tbody>
          {(adminLogs ?? []).map((item) => <tr key={item.id}><td>{formatAdminDate(item.created_at)}</td><td>{adminActivityActorLabel(item.actor_admin_id)}</td><td><span className={`${styles.chip} ${styles.chipRole}`}>{adminActivityLabel(item.action)}</span></td><td>{adminActivityTargetLabel(item.target_user_id)}</td><td>{adminActivitySummary(item.action, item.detail) || <span className={styles.cellMuted}>—</span>}</td></tr>)}
          {!adminLogs?.length && <tr><td colSpan={5}><div className={styles.empty}>Chưa có thao tác quản trị.</div></td></tr>}
        </tbody></table></div>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionTitleRow}><h2>Mở Workspace bởi Admin</h2><span>{accessLogs?.length ?? 0} mục gần nhất</span></div>
        {accessError && <p className="auth-feedback auth-feedback--error">Không tải được nhật ký truy cập.</p>}
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Thời gian</th><th>Admin</th><th>Workspace</th><th>Hành động</th></tr></thead><tbody>
          {(accessLogs ?? []).map((item: {id:number;created_at:string;admin_display_name:string|null;admin_email:string|null;workspace_name:string|null;workspace_slug:string|null;action:string}) => <tr key={item.id}><td>{formatAdminDate(item.created_at)}</td><td>{item.admin_email ?? item.admin_display_name ?? "—"}</td><td>{item.workspace_name ?? item.workspace_slug ?? "Workspace đã xóa"}</td><td>{adminActivityLabel(item.action)}</td></tr>)}
          {!accessLogs?.length && <tr><td colSpan={4}><div className={styles.empty}>Chưa có lượt truy cập Workspace từ Admin.</div></td></tr>}
        </tbody></table></div>
      </section>
    </AdminShell>
  );
}
