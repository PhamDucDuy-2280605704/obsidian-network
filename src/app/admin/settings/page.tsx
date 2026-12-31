import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/admin-shell";
import styles from "@/components/admin/admin.module.css";
import { requirePlatformAdmin, formatAdminDate } from "@/lib/admin/platform-admin";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { adminDeleteSettingAction, adminUpsertSettingAction } from "@/app/admin/actions";

export const metadata: Metadata = { title: "Cấu hình hệ thống", robots: { index: false, follow: false } };
type Props = { searchParams: Promise<{ status?: string }> };

const STATUS_MESSAGES: Record<string, string> = {
  saved: "Đã lưu cấu hình và ghi nhật ký quản trị.",
  deleted: "Đã xóa cấu hình và ghi nhật ký quản trị.",
  "audit-error": "Không ghi được nhật ký yêu cầu. Cấu hình chưa bị thay đổi.",
  "audit-warning": "Cấu hình đã thay đổi nhưng không ghi được nhật ký kết quả. Nhật ký yêu cầu ban đầu vẫn được lưu; hãy kiểm tra Nhật ký quản trị.",
  "save-error": "Không thể lưu cấu hình. Kiểm tra JSON và quyền service role.",
  "delete-error": "Không thể xóa cấu hình.",
  "confirm-required": "Chưa xác nhận xóa cấu hình. Hãy nhập chính xác XOA.",
  "not-found": "Không tìm thấy cấu hình cần xóa.",
  invalid: "Key cấu hình không hợp lệ.",
  "invalid-json": "Giá trị phải là JSON hợp lệ.",
};

export default async function AdminSettingsPage({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const { user } = await requirePlatformAdmin("/admin/settings");
  const service = createSupabaseServiceRoleClient();
  const { data: settings, error } = service
    ? await service.from("system_settings").select("key,value,updated_at,updated_by").order("key")
    : { data: null, error: new Error("Service role unavailable") };
  const statusMessage = params.status ? STATUS_MESSAGES[params.status] ?? "Không thể hoàn tất thao tác." : null;
  const statusSucceeded = params.status === "saved" || params.status === "deleted" || params.status === "audit-warning";

  return (
    <AdminShell section="settings" userId={user.id} email={user.email ?? null} title="Cấu hình hệ thống." description="Các cấu hình dạng JSON được quản lý phía máy chủ. Không lưu khóa bí mật hoặc credential trong bảng cấu hình này.">
      {statusMessage && <p className={`auth-feedback auth-feedback--${statusSucceeded ? "success" : "error"}`} role={statusSucceeded ? "status" : "alert"}>{statusMessage}</p>}
      {error && <p className="auth-feedback auth-feedback--error" role="alert">Không đọc được cấu hình. Kiểm tra migration Admin Portal và service role.</p>}
      <section className={styles.adminFormCard}>
        <h2>Thêm hoặc cập nhật cấu hình</h2>
        <form className="auth-form" action={adminUpsertSettingAction}>
          <label className="auth-field"><span>Key</span><input name="key" required maxLength={64} placeholder="site.registration_enabled"/></label>
          <label className="auth-field"><span>Value (JSON)</span><textarea name="value" required rows={3} defaultValue={'true'} /></label>
          <button className="button button--light" type="submit">Lưu cấu hình<PendingMark /></button>
        </form>
      </section>
      <section className={styles.section}>
        <div className={styles.sectionTitleRow}><h2>Cấu hình hiện tại</h2><span>{settings?.length ?? 0} keys</span></div>
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Key</th><th>Value</th><th>Cập nhật</th><th></th></tr></thead><tbody>
          {(settings ?? []).map((item) => <tr key={item.key}><td><strong>{item.key}</strong></td><td><code className={styles.jsonValue}>{JSON.stringify(item.value)}</code></td><td>{formatAdminDate(item.updated_at)}</td><td>
            <details className={styles.deleteDetails}>
              <summary className={`${styles.actionButton} ${styles.dangerButton}`}>Xóa</summary>
              <div className={styles.deleteConfirm}>
                <p>Xóa vĩnh viễn cấu hình <strong>{item.key}</strong>? Hãy nhập <code>XOA</code> để xác nhận.</p>
                <form action={adminDeleteSettingAction}>
                  <input type="hidden" name="key" value={item.key}/>
                  <label>Nhập XOA để xác nhận<input name="confirmation" type="text" autoComplete="off" spellCheck={false} pattern="XOA" required /></label>
                  <button className={`${styles.actionButton} ${styles.dangerButton}`} type="submit">Xác nhận xóa cấu hình<PendingMark /></button>
                </form>
              </div>
            </details>
          </td></tr>)}
          {!settings?.length && <tr><td colSpan={4}><div className={styles.empty}>Chưa có cấu hình.</div></td></tr>}
        </tbody></table></div>
      </section>
    </AdminShell>
  );
}
