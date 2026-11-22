import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = {
  title: "Tạo tài khoản",
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <AuthShell
      eyebrow="TÀI KHOẢN / ĐĂNG KÝ"
      title="Tạo tài khoản OBSIDIAN."
      description="Bắt đầu bằng email đã xác minh. Sau khi đăng ký, hãy mở thư xác nhận để kích hoạt phiên làm việc."
    >
      <AuthForm mode="register" />
    </AuthShell>
  );
}
