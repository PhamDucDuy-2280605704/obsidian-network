import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { adminDeleteSettingAction, adminUpsertSettingAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Cấu hình hệ thống", robots: { index: false, follow: false } };
type Props = { searchParams: Promise<{ status?: string }> };

export default async function AdminSettingsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/settings");
  const service = createSupabaseServiceRoleClient();
  const { data: settings, error } = service
    ? await service.from("system_settings").select("key,value,updated_at,updated_by").order("key")
    : { data: null, error: new Error("Service role unavailable") };

  return (
    <AdminShell section="settings" userId={user.id} email={user.email ?? null} title="Cấu hình hệ thống." description="Các cấu hình dạng JSON được quản lý phía máy chủ. Không lưu khóa bí mật hoặc credential trong bảng cấu hình này.">
      {params.status && <p className={`auth-feedback auth-feedback--${params.status === "saved" || params.status === "deleted" ? "success" : "error"}`} role="status">{params.status === "saved" ? "Đã lưu cấu hình." : params.status === "deleted" ? "Đã xóa cấu hình." : "Không thể lưu cấu hình. Kiểm tra JSON và quyền service role."}</p>}
      {error && <p className="auth-feedback auth-feedback--error" role="alert">Không đọc được cấu hình. Kiểm tra migration Admin Portal và service role.</p>}
      <section className={styles.adminFormCard}>
        <h2>Thêm hoặc cập nhật cấu hình</h2>
        <form className="auth-form" action={adminUpsertSettingAction}>
          <label className="auth-field"><span>Key</span><input name="key" required maxLength={64} placeholder="site.registration_enabled"/></label>
          <label className="auth-field"><span>Value (JSON)</span><textarea name="value" required rows={3} defaultValue={'true'} /></label>
          <button className="button button--light" type="submit">Lưu cấu hình</button>
        </form>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionTitleRow}><h2>Cấu hình hiện tại</h2><span>{settings?.length ?? 0} keys</span></div>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Key</th><th>Value</th><th>Cập nhật</th><th></th></tr></thead><tbody>
          {(settings ?? []).map((item) => <tr key={item.key}><td><strong>{item.key}</strong></td><td><code className={styles.jsonValue}>{JSON.stringify(item.value)}</code></td><td>{formatAdminDate(item.updated_at)}</td><td><form action={adminDeleteSettingAction}><input type="hidden" name="key" value={item.key}/><button className={`${styles.actionButton} ${styles.dangerButton}`} type="submit">Xóa</button></form></td></tr>)}
          {!settings?.length && <tr><td colSpan={4}><div className={styles.empty}>Chưa có cấu hình.</div></td></tr>}
        </tbody></table></div>
      </section>
    </AdminShell>
  );
}
