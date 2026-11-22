import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu",
  robots: { index: false, follow: false },
};

type ResetPasswordPageProps = {
  searchParams: Promise<{ status?: string }>;
};

async function ResetPasswordContent({ searchParams }: ResetPasswordPageProps) {
  const params = await searchParams;

  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / MẬT KHẨU MỚI"
      title="Tạo mật khẩu mới."
      description="Mở trực tiếp liên kết khôi phục trong email. Biểu mẫu chỉ xuất hiện sau khi Supabase xác nhận sự kiện khôi phục mật khẩu."
    >
      {params.status === "invalid" ? (
        <div className="auth-notice" role="alert">
          <strong>Liên kết khôi phục không hợp lệ hoặc đã hết hạn.</strong>
          <span>Hãy yêu cầu một email khôi phục mới rồi mở liên kết mới nhất.</span>
          <Link href="/forgot-password">Yêu cầu liên kết mới</Link>
        </div>
      ) : (
        <>
          <div className="auth-notice" role="status">
            Trang này cần một phiên khôi phục mật khẩu hợp lệ được tạo từ email.
          </div>
          <AuthForm mode="reset-password" />
        </>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage(props: ResetPasswordPageProps) {
  return (
    <Suspense
      fallback={
        <AuthShell
          eyebrow="TÀI KHOẢN / MẬT KHẨU MỚI"
          title="Đang kiểm tra liên kết."
          description="Đang xác nhận trạng thái khôi phục mật khẩu."
        />
      }
    >
      <ResetPasswordContent searchParams={props.searchParams} />
    </Suspense>
  );
}