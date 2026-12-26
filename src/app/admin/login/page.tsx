import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Đăng nhập Admin",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function safeAdminReturn(value: string | string[] | undefined) {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !candidate.startsWith("/admin/") || candidate.startsWith("//") || candidate.startsWith("/admin/login")) return "/admin";
  return candidate;
}

/**
 * Keep request-time work behind Suspense while preserving a prerenderable shell.
 * Cache Components requires connection()/searchParams to suspend below a boundary.
 */
export default function AdminLoginPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<AdminLoginFallback />}>
      <AdminLoginContent searchParams={searchParams} />
    </Suspense>
  );
}

function AdminLoginFallback() {
  return (
    <main tabIndex={-1} id="main-content" className="auth-page admin-auth-page">
      <section className="auth-shell admin-auth-shell" aria-busy="true" aria-live="polite">
        <div className="admin-auth-brand" aria-label="OBSIDIAN ADMIN">
          <span className="admin-auth-emblem">◇</span>
          <span><strong>OBSIDIAN</strong><small>ADMIN PORTAL</small></span>
        </div>
        <span className="eyebrow">RESTRICTED ACCESS / ADMINISTRATORS ONLY</span>
        <h1 className="auth-title">Đang tải không gian quản trị.</h1>
        <p className="auth-description">Đang kiểm tra phiên Admin Portal…</p>
      </section>
    </main>
  );
}

async function AdminLoginContent({ searchParams }: Props) {
  await connection();
  const params = await searchParams;
  const returnTo = safeAdminReturn(params.next);

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseAdminServerClient();
    if (supabase) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!error && user) {
          const { data: allowed, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
          if (!roleError && allowed === true) redirect(returnTo);
          await supabase.auth.signOut({ scope: "local" });
        }
      } catch {
        // The login form remains available when Auth is temporarily unavailable.
      }
    }
  }

  const message = params.status === "denied"
    ? "Tài khoản này không có quyền truy cập Admin Portal."
    : params.status === "user-portal-denied"
      ? "Phiên User Portal không được phép truy cập khu vực quản trị. Hãy đăng nhập bằng tài khoản Admin."
      : params.status === "auth-unavailable"
        ? "Không thể xác minh phiên quản trị. Hãy thử lại."
        : params["signed-out"] === "1"
          ? "Bạn đã đăng xuất khỏi Admin Portal."
          : "";

  return (
    <main tabIndex={-1} id="main-content" className="auth-page admin-auth-page">
      <section className="auth-shell admin-auth-shell">
        <div className="admin-auth-brand" aria-label="OBSIDIAN ADMIN">
          <span className="admin-auth-emblem">◇</span>
          <span><strong>OBSIDIAN</strong><small>ADMIN PORTAL</small></span>
        </div>
        <span className="eyebrow">RESTRICTED ACCESS / ADMINISTRATORS ONLY</span>
        <h1 className="auth-title">Không gian quản trị.</h1>
        <p className="auth-description">Đăng nhập bằng tài khoản Platform Admin. Phiên này độc lập với User Portal.</p>
        {message && <p className="auth-feedback auth-feedback--error" role="status">{message}</p>}
        <AdminLoginForm returnTo={returnTo} />
        <div className="auth-back-link"><Link href="/">← Về trang chủ công khai</Link></div>
      </section>
    </main>
  );
}
