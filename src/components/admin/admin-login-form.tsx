"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseAdminBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function AdminLoginForm({ returnTo = "/admin" }: { returnTo?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!isSupabaseConfigured()) {
      setError("Chưa cấu hình Supabase. Kiểm tra .env.local.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const supabase = createSupabaseAdminBrowserClient();
    if (!supabase) {
      setError("Không thể kết nối dịch vụ xác thực.");
      return;
    }

    setPending(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        setError("Thông tin đăng nhập Admin không hợp lệ.");
        return;
      }
      const { data: allowed, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
      if (roleError || allowed !== true) {
        await supabase.auth.signOut({ scope: "local" });
        setError("Tài khoản này không được cấp quyền Admin. Hãy sử dụng User Portal tại /login.");
        return;
      }
      router.replace(returnTo);
      router.refresh();
    } catch {
      setError("Không thể xác minh quyền Admin lúc này. Vui lòng thử lại.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label className="auth-field">
        <span>Email quản trị</span>
        <input name="email" type="email" autoComplete="username" maxLength={254} required />
      </label>
      <label className="auth-field">
        <span>Mật khẩu</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="auth-feedback auth-feedback--error" role="alert">{error}</p>}
      <button className="button button--light auth-submit admin-login-submit" type="submit" disabled={pending}>
        {pending ? "Đang xác minh..." : "Đăng nhập Admin"}
      </button>
    </form>
  );
}
