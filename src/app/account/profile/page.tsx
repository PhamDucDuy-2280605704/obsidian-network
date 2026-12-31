import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateProfileAction } from "@/app/actions/account";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { PrivateTopbar } from "@/components/private/private-topbar";
import privateScale from "@/components/private/private-scale.module.css";
import { PrivateLoading } from "@/components/private/private-loading";
import { DisplayNameInput } from "@/components/auth/display-name-input";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Hồ sơ tài khoản",
  robots: { index: false, follow: false },
};

type ProfilePageProps = { searchParams: Promise<{ status?: string; password?: string }> };

async function AccountProfileContent({ searchParams }: ProfilePageProps) {
  await connection();
  const params = await searchParams;
  if (!isSupabaseConfigured()) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login?next=%2Faccount%2Fprofile");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <>
      <PrivateTopbar current="account" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
      <div className="container account-container">
        <header className="account-heading">
          <span className="eyebrow">TÀI KHOẢN / HỒ SƠ</span>
          <h1>Hồ sơ của bạn.</h1>
          <p>Thông tin cá nhân chỉ được truy cập bởi tài khoản đang đăng nhập.</p>
          <div className="auth-form-links">
            <Link href="/workspaces">← Quay về Workspace</Link>
          </div>
        </header>

        <section className="account-card" aria-labelledby="profile-title">
          <div className="account-card-heading">
            <div><span className="eyebrow">THÔNG TIN CÁ NHÂN</span><h2 id="profile-title">Hồ sơ tài khoản</h2></div>
            <span className="account-status">PHIÊN ĐĂNG NHẬP HỢP LỆ</span>
          </div>
          <p className="account-email">Email: <strong>{user.email ?? "Không có email"}</strong></p>
          {params.status === "signout-error" && (
            <p className="auth-feedback auth-feedback--error" role="alert">
              Chưa thể đăng xuất khỏi phiên này. Hãy thử lại và chỉ đóng trang sau khi đăng xuất thành công.
            </p>
          )}

          {params.status === "session-changed" && (
            <p className="auth-feedback auth-feedback--error" role="alert">
              Phiên đăng nhập đã thay đổi kể từ khi trang được tải. Thao tác chưa được thực hiện. Hãy tải lại trang và kiểm tra tài khoản hiện tại.
            </p>
          )}
          {profileError ? (
            <div className="auth-notice" role="status">
              {devHint("Chưa đọc được hồ sơ. Hãy xác nhận migration Module 2 đã được áp dụng trên Supabase Local và thử tải lại.", "Chưa đọc được hồ sơ lúc này. Hãy tải lại trang sau ít phút.")}
            </div>
          ) : (
            <form className="auth-form account-profile-form" action={updateProfileAction}>
              <input type="hidden" name="expected_user_id" value={user.id} />
              <label className="auth-field">
                <span>Tên hiển thị</span>
                <DisplayNameInput defaultValue={profile?.display_name ?? ""} />
              </label>
              {params.status === "saved" && <p className="auth-feedback auth-feedback--success" role="status">Đã lưu hồ sơ.</p>}
              {params.status === "invalid" && <p className="auth-feedback auth-feedback--error" role="alert">Tên hiển thị phải có từ 1 đến 80 ký tự Unicode.</p>}
              {params.status === "save-error" && <p className="auth-feedback auth-feedback--error" role="alert">{devHint("Không thể cập nhật hồ sơ. Hãy kiểm tra migration và RLS.", "Không thể cập nhật hồ sơ lúc này. Hãy thử lại sau ít phút.")}</p>}
              {params.password === "updated" && <p className="auth-feedback auth-feedback--success" role="status">Mật khẩu đã được cập nhật.</p>}
              <button className="button button--light" type="submit">Lưu thay đổi<PendingMark /></button>
            </form>
          )}
        </section>

        <section className="account-actions" aria-label="Bảo mật tài khoản">
          <Link className="button button--outline" href="/account/deletion-request">Yêu cầu xóa tài khoản</Link>
        </section>
      </div>
    </main>
    </>
  );
}

export default function AccountProfilePage(props: ProfilePageProps) {
  return (
    <Suspense fallback={<PrivateLoading current="account" label="Đang tải hồ sơ tài khoản..." />}>
      <AccountProfileContent searchParams={props.searchParams} />
    </Suspense>
  );
}
