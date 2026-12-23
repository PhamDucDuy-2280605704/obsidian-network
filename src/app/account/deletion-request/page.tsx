import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestAccountDeletionAction } from "@/app/actions/account";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { PrivateTopbar } from "@/components/private/private-topbar";
import privateScale from "@/components/private/private-scale.module.css";
import { PrivateLoading } from "@/components/private/private-loading";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Yêu cầu xóa tài khoản",
  robots: { index: false, follow: false },
};

type DeletionRequestPageProps = { searchParams: Promise<{ status?: string }> };

async function AccountDeletionRequestContent({ searchParams }: DeletionRequestPageProps) {
  await connection();
  const params = await searchParams;
  if (!isSupabaseConfigured()) return <main className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login?next=%2Faccount%2Fdeletion-request");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();

  const accountDisplayName = profile?.display_name?.trim() || user.email?.split("@")[0] || "Chưa đặt tên";
  const accountEmail = user.email ?? "Không có email";

  const { data: requests, error } = await supabase
    .from("account_deletion_requests")
    .select("id, status, requested_at")
    .eq("user_id", user.id)
    .order("requested_at", { ascending: false })
    .limit(5);

  const activeRequest = requests?.find((request) => ["requested", "under_review", "approved"].includes(request.status));

  return (
    <>
      <PrivateTopbar current="account" userId={user.id} email={user.email ?? null} />
      <main className={`account-page ${privateScale.scale}`}>
      <div className="container account-container">
        <header className="account-heading">
          <span className="eyebrow">TÀI KHOẢN / QUYỀN RIÊNG TƯ</span>
          <h1>Yêu cầu xóa tài khoản.</h1>
          <p>Gửi yêu cầu để đội ngũ có thẩm quyền xem xét theo quy trình. Gửi yêu cầu không xóa tài khoản ngay lập tức.</p>
        </header>

        <section className="account-card">
          <div className="account-card-heading"><h2>Trạng thái xử lý</h2><span className="account-status">CÓ KIỂM SOÁT</span></div>
          <div className="auth-notice account-identity-notice" aria-label="Danh tính tài khoản đang đăng nhập">
            <strong>TÀI KHOẢN ÁP DỤNG CHO YÊU CẦU NÀY</strong>
            <p>Tên hiển thị: <strong>{accountDisplayName}</strong></p>
            <p>Email: <strong>{accountEmail}</strong></p>
          </div>
          {params.status === "session-changed" && (
            <p className="auth-feedback auth-feedback--error" role="alert">
              Phiên đăng nhập đã thay đổi kể từ khi trang được tải. Yêu cầu chưa được gửi. Hãy tải lại trang và xác nhận lại tài khoản hiện tại.
            </p>
          )}
          {error ? (
            <div className="auth-notice" role="status">{devHint("Chưa đọc được yêu cầu. Hãy xác nhận migration Module 2 đã được áp dụng trên Supabase Local.", "Chưa đọc được yêu cầu lúc này. Hãy tải lại trang sau ít phút.")}</div>
          ) : activeRequest ? (
            <p className="auth-feedback auth-feedback--info" role="status">Yêu cầu của tài khoản <strong>{accountDisplayName}</strong> ({accountEmail}) đang ở trạng thái: <strong>{activeRequest.status}</strong>. Không thể tạo yêu cầu đang mở thứ hai.</p>
          ) : (
            <>
              <p>Yêu cầu sẽ được ghi nhận để xem xét. Tài khoản, phiên đăng nhập và dữ liệu Workspace không bị xóa bởi thao tác này.</p>
              <form className="auth-form deletion-request-form" action={requestAccountDeletionAction}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <label className="auth-confirm-row">
                  <input type="checkbox" name="confirm_request" value="yes" required />
                  <span>Tôi xác nhận yêu cầu xem xét này áp dụng cho tài khoản <strong>{accountDisplayName}</strong> ({accountEmail}). Tôi hiểu thao tác này không xóa tài khoản ngay.</span>
                </label>
                <button className="button button--light" type="submit">Gửi yêu cầu xem xét cho tài khoản này</button>
              </form>
            </>
          )}
          {!error && activeRequest && params.status === "requested" && (
            <p className="auth-feedback auth-feedback--success" role="status">
              Đã ghi nhận yêu cầu xem xét cho <strong>{accountDisplayName}</strong> ({accountEmail}).
            </p>
          )}
          {!error && activeRequest && params.status === "already-pending" && (
            <p className="auth-feedback auth-feedback--info" role="status">
              Tài khoản <strong>{accountDisplayName}</strong> ({accountEmail}) đã có một yêu cầu đang được xử lý.
            </p>
          )}
          {params.status === "confirmation-required" && <p className="auth-feedback auth-feedback--error" role="alert">Hãy xác nhận nội dung trước khi gửi yêu cầu.</p>}
          {params.status === "error" && <p className="auth-feedback auth-feedback--error" role="alert">Chưa thể gửi yêu cầu. Vui lòng thử lại.</p>}
        </section>
        <div className="auth-form-links">
          <Link href="/workspaces">← Về Workspace</Link>
          <Link href="/account/profile">Quay lại hồ sơ</Link>
        </div>
      </div>
    </main>
    </>
  );
}

export default function AccountDeletionRequestPage(props: DeletionRequestPageProps) {
  return (
    <Suspense fallback={<PrivateLoading current="account" label="Đang tải trạng thái yêu cầu..." />}>
      <AccountDeletionRequestContent searchParams={props.searchParams} />
    </Suspense>
  );
}
