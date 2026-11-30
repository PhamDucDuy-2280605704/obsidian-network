import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Tạo tài khoản",
  robots: { index: false, follow: false },
};

async function RegisterContent() {
  await connection();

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
    if (authenticated) redirect("/workspaces");
  }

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

export default function RegisterPage() {
  return (
    <Suspense fallback={<AuthShell eyebrow="TÀI KHOẢN / ĐĂNG KÝ" title="Đang kiểm tra phiên." description="Đang chuẩn bị biểu mẫu đăng ký an toàn." />}>
      <RegisterContent />
    </Suspense>
  );
}
