import { PendingMark } from "@/components/ui/pending-mark";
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
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { devHint } from "@/lib/supabase/local";

export const metadata: Metadata = {
  title: "Yêu cầu xóa tài khoản",
  robots: { index: false, follow: false },
};

type DeletionRequestPageProps = { searchParams: Promise<{ status?: string }> };

async function AccountDeletionRequestContent({ searchParams }: DeletionRequestPageProps) {
  await connection();
  const params = await searchParams;
  if (!isSupabaseConfigured()) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return <main tabIndex={-1} id="main-content" className="account-page"><div className="container account-card"><SupabaseSetupNotice /></div></main>;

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

  const activeRequest = requests?.find((request) => ["requested", "under_review", "approved", "deleting"].includes(request.status));

  const { data: confirmation } = activeRequest
    ? (await createSupabaseServiceRoleClient()?.from("account_deletion_confirmations").select("sent_at, confirmed_at").eq("request_id", activeRequest.id).maybeSingle()) ?? { data: null }
    : { data: null };
  const awaitingEmail = activeRequest?.status === "requested" && !confirmation?.confirmed_at;

  return (
    <>
      <PrivateTopbar current="account" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
      <div className="container account-container">
        <header className="account-heading">
          <span className="eyebrow">TÀI KHOẢN / QUYỀN RIÊNG TƯ</span>
          <h1>Yêu cầu xóa tài khoản.</h1>
          <p>Hệ thống gửi email xác nhận đến địa chỉ của bạn. Tài khoản chỉ bị xóa sau khi bạn xác nhận từ email đó.</p>
        </header>

        <section className="account-card">
          {params.status === "sent-untracked" && (
            <p className="auth-feedback auth-feedback--info" role="status">
              Máy chủ email đã chấp nhận email nhưng hệ thống chưa lưu được thời điểm gửi. Hãy kiểm tra Hộp thư đến và Spam; không gửi lại ngay vì hệ thống vẫn áp dụng thời gian chờ 2 phút.
            </p>
          )}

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
            <div className="auth-notice" role="status">{devHint("Chưa đọc được yêu cầu. Hãy xác nhận các migration cần thiết đã được áp dụng trên Supabase Hosted.", "Chưa đọc được yêu cầu lúc này. Hãy tải lại trang sau ít phút.")}</div>
          ) : activeRequest && !awaitingEmail ? (
            <p className="auth-feedback auth-feedback--info" role="status">Yêu cầu của tài khoản <strong>{accountDisplayName}</strong> ({accountEmail}) đang ở trạng thái: <strong>{awaitingEmail ? "chờ xác nhận email" : activeRequest.status === "deleting" ? "đang xử lý xóa tài khoản" : activeRequest.status}</strong>. Không thể tạo yêu cầu đang mở thứ hai.</p>
          ) : (
            <>
              {awaitingEmail && <p className="auth-feedback auth-feedback--info" role="status">Yêu cầu đang chờ xác nhận email. {confirmation?.sent_at ? "Đã gửi email, hãy kiểm tra Hộp thư đến và Spam." : "Chưa gửi được email."}</p>}
              <p>Bước này chỉ gửi email. Khi bạn xác nhận từ email, tài khoản bị xóa vĩnh viễn và không khôi phục được.</p>
              <form className="auth-form deletion-request-form" action={requestAccountDeletionAction}>
                <input type="hidden" name="expected_user_id" value={user.id} />
                <label className="auth-confirm-row">
                  <input type="checkbox" name="confirm_request" value="yes" required />
                  <span>Tôi muốn xóa tài khoản <strong>{accountDisplayName}</strong> ({accountEmail}). Tôi hiểu việc xác nhận qua email sẽ xóa vĩnh viễn tài khoản.</span>
                </label>
                <button className="button button--light" type="submit">{awaitingEmail ? "Gửi lại email xác nhận" : "Gửi email xác nhận xóa"}<PendingMark /></button>
              </form>
            </>
          )}
          {params.status === "cooldown" && <p className="auth-feedback auth-feedback--info" role="status">Vui lòng đợi 2 phút rồi gửi lại.</p>}
          {params.status === "mail-error" && <p className="auth-feedback auth-feedback--error" role="alert">Gửi email thất bại. Kiểm tra cấu hình SMTP rồi thử lại.</p>}
          {!error && activeRequest && params.status === "requested" && (
            <p className="auth-feedback auth-feedback--success" role="status">
              Đã ghi nhận yêu cầu xóa cho <strong>{accountDisplayName}</strong> ({accountEmail}).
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
