"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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

    setPending(true);
    try {
      // Admin auth is handled by the server route so the browser only owns
      // the User Portal GoTrue client. The API route writes the Admin cookie.
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;

      if (!response.ok) {
        setError(result?.error ?? "Không thể xác minh quyền Admin lúc này. Vui lòng thử lại.");
        return;
      }

      router.replace(returnTo);
      router.refresh();
    } catch {
      setError("Không thể kết nối dịch vụ xác thực Admin. Vui lòng thử lại.");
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
