import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / MẬT KHẨU MỚI"
      title="Tạo mật khẩu mới."
      description="Trang này chỉ hoạt động sau khi mở liên kết khôi phục hợp lệ được gửi đến email của bạn."
    >
      <AuthForm mode="reset-password" />
    </AuthShell>
  );
}
