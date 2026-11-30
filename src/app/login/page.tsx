import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { safeInternalPath } from "@/lib/auth/redirects";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Đăng nhập",
  robots: { index: false, follow: false },
};

type LoginPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function LoginContent({ searchParams }: LoginPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = typeof params.next === "string" ? params.next : undefined;
  const returnTo = safeInternalPath(nextValue, "/workspaces");

  if (isSupabaseConfigured()) {
    let authenticated = false;
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { data: { user }, error } = await supabase.auth.getUser();
        authenticated = !error && Boolean(user);
      }
    } catch {
      // Keep the login form available if the local Auth service is temporarily unreachable.
    }
    if (authenticated) redirect(returnTo);
  }

  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / ĐĂNG NHẬP"
      title="Chào mừng trở lại."
      description="Đăng nhập để tiếp tục đến không gian làm việc của bạn."
    >
      <AuthForm mode="login" returnTo={returnTo} />
    </AuthShell>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense fallback={<AuthShell eyebrow="TÀI KHOẢN / ĐĂNG NHẬP" title="Đang tải đăng nhập." description="Đang chuẩn bị biểu mẫu xác thực an toàn." />}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
