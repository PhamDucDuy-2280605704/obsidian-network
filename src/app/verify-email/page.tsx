import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Xác minh email",
  robots: { index: false, follow: false },
};

type VerifyEmailPageProps = {
  searchParams: Promise<{ status?: string }>;
};

async function VerifyEmailContent({ searchParams }: VerifyEmailPageProps) {
  await connection();
  const params = await searchParams;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (user) redirect("/account/profile");
  }

  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / XÁC MINH EMAIL"
      title="Kiểm tra hộp thư của bạn."
      description="Mở liên kết xác minh trong email để hoàn tất đăng ký. Với môi trường Supabase Local, email được hiển thị trong Mailpit."
    >
      {params.status === "invalid" && (
        <p className="auth-feedback auth-feedback--error" role="alert">
          Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu gửi lại email xác minh.
        </p>
      )}
      <div className="auth-notice" role="status">
        Liên kết xác minh có thời hạn và chỉ dùng một lần. Nhập lại email để yêu cầu gửi hướng dẫn xác minh mới.
      </div>
      <AuthForm mode="verify-email" />
      <div className="auth-form-links"><Link href="/login">Quay lại đăng nhập</Link></div>
    </AuthShell>
  );
}

export default function VerifyEmailPage(props: VerifyEmailPageProps) {
  return (
    <Suspense fallback={<AuthShell eyebrow="TÀI KHOẢN / XÁC MINH EMAIL" title="Đang kiểm tra phiên." description="Đang xác nhận trạng thái tài khoản của bạn." />}>
      <VerifyEmailContent searchParams={props.searchParams} />
    </Suspense>
  );
}
