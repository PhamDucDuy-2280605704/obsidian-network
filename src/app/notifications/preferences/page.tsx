import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { updateNotificationPreferencesAction } from "@/app/actions/notifications";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import styles from "../notifications.module.css";
import { PrivateTopbar } from "@/components/private/private-topbar";
import privateScale from "@/components/private/private-scale.module.css";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Tùy chỉnh thông báo",
  robots: { index: false, follow: false },
};

type PageProps = { searchParams: Promise<{ status?: string }> };

export default async function NotificationPreferencesPage({ searchParams }: PageProps) {
  await connection();
  const query = await searchParams;
  if (!isSupabaseConfigured()) {
    return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;
  }
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login?next=%2Fnotifications%2Fpreferences");

  const { data, error } = await supabase
    .from("notification_preferences")
    .select("invitation_updates_enabled,workspace_activity_enabled")
    .eq("user_id", user.id)
    .maybeSingle();
  const invitationEnabled = data?.invitation_updates_enabled ?? true;
  const workspaceEnabled = data?.workspace_activity_enabled ?? true;

  return (
    <>
      <PrivateTopbar current="notifications" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
      <div className={`container ${styles.container}`}>
        <header className={styles.header}>
          <div>
            <span className="eyebrow">OBSIDIAN NETWORK / THÔNG BÁO</span>
            <h1>Tùy chỉnh thông báo</h1>
            <p>Chọn nhóm thông báo thông thường bạn muốn nhận trong hộp thư cá nhân.</p>
          </div>
          <Link className="button button--outline button--small" href="/notifications">Quay lại thông báo</Link>
        </header>

        {query.status === "saved" && <p className="auth-feedback auth-feedback--success" role="status">Đã lưu tùy chỉnh thông báo.</p>}
        {query.status === "save-error" && <p className="auth-feedback auth-feedback--error" role="alert">{devHint("Không thể lưu tùy chỉnh. Kiểm tra migration và quyền RLS của notification_preferences.", "Không thể lưu tùy chỉnh lúc này. Hãy thử lại sau ít phút.")}</p>}
        {query.status === "session-changed" && <p className="auth-feedback auth-feedback--error" role="alert">Phiên đăng nhập đã thay đổi. Hãy tải lại trang.</p>}
        {error && <p className="auth-feedback auth-feedback--error" role="alert">Không đọc được tùy chỉnh hiện tại. Giá trị mặc định đang được hiển thị.</p>}

        <section className="account-card">
          <div className="account-card-heading">
            <div><span className="eyebrow">HỘP THƯ CÁ NHÂN</span><h2>Nhóm thông báo có thể tùy chỉnh</h2></div>
          </div>
          <form className="auth-form" action={updateNotificationPreferencesAction}>
            <input type="hidden" name="expected_user_id" value={user.id} />
            <label className="auth-field" style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <input type="checkbox" name="invitation_updates_enabled" defaultChecked={invitationEnabled} style={{ width: 18, height: 18, marginTop: 3 }} />
              <span><strong>Lời mời Workspace</strong><small style={{ display: "block", marginTop: 5, color: "var(--muted, #9da1aa)" }}>Khi bạn được mời, lời mời bị thu hồi hoặc người bạn mời đã tham gia.</small></span>
            </label>
            <label className="auth-field" style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <input type="checkbox" name="workspace_activity_enabled" defaultChecked={workspaceEnabled} style={{ width: 18, height: 18, marginTop: 3 }} />
              <span><strong>Hoạt động Workspace thông thường</strong><small style={{ display: "block", marginTop: 5, color: "var(--muted, #9da1aa)" }}>Khi tên, mô tả hoặc đường dẫn Workspace được cập nhật.</small></span>
            </label>
            <div className="auth-feedback auth-feedback--info" role="note">
              Thông báo liên quan đến bảo mật và quyền truy cập — như bị gỡ khỏi Workspace, đổi vai trò, chuyển Owner, lưu trữ hoặc khôi phục — luôn được gửi và không thể tắt tại đây.
            </div>
            <button className="button button--light" type="submit">Lưu tùy chỉnh<PendingMark /></button>
          </form>
        </section>
        <footer className={styles.footer}><Link href="/notifications">← Trung tâm thông báo</Link><span>{user.email ?? "Tài khoản"}</span></footer>
      </div>
    </main>
    </>
  );
}
