import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { safeInternalPath } from "@/lib/auth/redirects";
import { DEFAULT_RETURN_PATH } from "@/lib/auth/return-path";

export const metadata: Metadata = {
  title: "Tạo tài khoản",
  robots: { index: false, follow: false },
};

type RegisterPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function RegisterContent({ searchParams }: RegisterPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = typeof params.next === "string" ? params.next : undefined;
  const returnTo = safeInternalPath(nextValue, DEFAULT_RETURN_PATH);

  if (isSupabaseConfigured()) {
    let authenticated = false;
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const { data: { user }, error } = await supabase.auth.getUser();
        authenticated = !error && Boolean(user);
      }
    } catch {
      // Keep registration available if the local Auth service is temporarily unreachable.
    }
    if (authenticated) redirect(returnTo);
  }

  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / ĐĂNG KÝ"
      title="Tạo tài khoản OBSIDIAN."
      description="Điền thông tin để tạo tài khoản. Nếu xác minh email được bật, bạn sẽ nhận được thư xác nhận trước khi đăng nhập."
    >
      <AuthForm mode="register" returnTo={returnTo} />
    </AuthShell>
  );
}

export default function RegisterPage(props: RegisterPageProps) {
  return (
    <Suspense fallback={<AuthShell eyebrow="TÀI KHOẢN / ĐĂNG KÝ" title="Đang kiểm tra phiên." description="Đang chuẩn bị biểu mẫu đăng ký an toàn." />}>
      <RegisterContent searchParams={props.searchParams} />
    </Suspense>
  );
}
