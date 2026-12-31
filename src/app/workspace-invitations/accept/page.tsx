
import { PendingMark } from "@/components/ui/pending-mark";
import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { acceptWorkspaceInvitationAction } from "@/app/actions/workspaces";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PrivateTopbar } from "@/components/private/private-topbar";
import privateScale from "@/components/private/private-scale.module.css";
import { PrivateLoading } from "@/components/private/private-loading";

export const metadata: Metadata = {
  title: "Chấp nhận lời mời Workspace",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{ token?: string; status?: string }>;
};

async function AcceptWorkspaceInvitationPageContent({
  searchParams,
}: PageProps) {
  await connection();

  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  const validToken =
    token.length >= 32 &&
    token.length <= 128 &&
    /^[A-Za-z0-9_-]+$/.test(token);

  if (!validToken) {
    return (
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-container">
          <section className="account-card">
            <span className="eyebrow">WORKSPACE / INVITATION</span>
            <h1>Liên kết lời mời không hợp lệ.</h1>
            <p>
              Lời mời có thể đã hết hạn, bị thu hồi hoặc liên kết không đầy đủ.
            </p>
            <Link href="/login" className="button button--outline">
              Đăng nhập
            </Link>
          </section>
        </div>
      </main>
    );
  }

  if (!isSupabaseConfigured()) {
    return (
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-card">
          <SupabaseSetupNotice />
        </div>
      </main>
    );
  }

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <main tabIndex={-1} id="main-content" className="account-page">
        <div className="container account-card">
          <SupabaseSetupNotice />
        </div>
      </main>
    );
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect(
      `/login?next=${encodeURIComponent(
        `/workspace-invitations/accept?token=${token}`,
      )}`,
    );
  }

  return (
    <>
      <PrivateTopbar current="dashboard" userId={user.id} email={user.email ?? null} />
      <main tabIndex={-1} id="main-content" className={`account-page ${privateScale.scale}`}>
      <div
        className="container account-container"
        style={{ maxWidth: 680 }}
      >
        <header className="account-heading">
          <span className="eyebrow">
            OBSIDIAN NETWORK / WORKSPACE
          </span>

          <h1>Bạn được mời tham gia Workspace.</h1>

          <p>
            Hãy xác nhận tài khoản đang đăng nhập. Lời mời chỉ có
            thể được chấp nhận bằng email đã xác minh trùng với
            email nhận lời mời.
          </p>
        </header>

        <section className="account-card">
          <div className="account-card-heading">
            <div>
              <span className="eyebrow">TÀI KHOẢN HIỆN TẠI</span>
              <h2>{user.email ?? "Không có email"}</h2>
            </div>

            <span className="account-status">
              {user.email_confirmed_at
                ? "ĐÃ XÁC MINH"
                : "CHƯA XÁC MINH"}
            </span>
          </div>

          {params.status === "email-unverified" && (
            <p
              className="auth-feedback auth-feedback--error"
              role="alert"
            >
              Email tài khoản chưa được xác minh. Hãy hoàn tất
              xác minh rồi mở lại liên kết lời mời.
            </p>
          )}

          {!user.email_confirmed_at ? (
            <p className="auth-notice" role="status">
              Cần xác minh email trước khi chấp nhận. Không thể
              dùng email khác với địa chỉ được mời.
            </p>
          ) : (
            <form
              className="auth-form"
              action={acceptWorkspaceInvitationAction}
            >
              <input
                type="hidden"
                name="token"
                value={token}
              />

              <input
                type="hidden"
                name="expected_user_id"
                value={user.id}
              />

              <p className="auth-notice">
                Khi chấp nhận, tài khoản này sẽ được thêm vào
                Workspace với vai trò đã được Owner mời.
              </p>

              <button
                className="button button--light"
                type="submit"
              >
                Chấp nhận lời mời<PendingMark />
              </button>
            </form>
          )}

          <p className="auth-form-links">
            <Link href="/dashboard">Quay lại Tổng quan</Link>
            <Link href="/account/profile">Đổi tài khoản</Link>
          </p>
        </section>
      </div>
    </main>
    </>
  );
}

export default function AcceptWorkspaceInvitationPage({
  searchParams,
}: PageProps) {
  return (
    <Suspense
      fallback={<PrivateLoading current="dashboard" label="Đang kiểm tra lời mời Workspace..." />}
    >
      <AcceptWorkspaceInvitationPageContent
        searchParams={searchParams}
      />
    </Suspense>
  );
}
