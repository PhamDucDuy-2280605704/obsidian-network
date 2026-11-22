import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / KHÔI PHỤC"
      title="Đặt lại mật khẩu."
      description="Nhập email đã đăng ký. Nếu tài khoản tồn tại, hệ thống sẽ gửi hướng dẫn khôi phục."
    >
      <AuthForm mode="forgot-password" />
    </AuthShell>
  );
}
