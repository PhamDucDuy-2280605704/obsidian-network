"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";

type AuthMode = "login" | "register" | "forgot-password" | "reset-password" | "verify-email";
type Feedback = { kind: "success" | "error" | "info"; text: string } | null;

function authCallbackUrl(nextPath: string): string {
  const callback = new URL("/auth/callback", window.location.origin);
  callback.searchParams.set("next", nextPath);
  return callback.toString();
}

function passwordIsStrong(password: string): boolean {
  return password.length >= 10 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

const RECOVERY_MARKER_KEY = "obsidian:password-recovery-user";

function clearRecoveryMarker() {
  try {
    window.sessionStorage.removeItem(RECOVERY_MARKER_KEY);
  } catch {
    // Storage may be unavailable; recovery event remains the primary signal.
  }
}

export function AuthForm({
  mode,
  returnTo = "/account/profile",
}: {
  mode: AuthMode;
  returnTo?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [recoveryReady, setRecoveryReady] = useState(mode !== "reset-password");

  useEffect(() => {
    if (mode !== "reset-password") return;

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let recoveryEventReceived = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session?.user?.id) {
        recoveryEventReceived = true;

        try {
          window.sessionStorage.setItem(RECOVERY_MARKER_KEY, session.user.id);
        } catch {
          // The current recovery event still enables this mounted form.
        }

        setRecoveryReady(true);
        return;
      }

      if (event === "INITIAL_SESSION") {
        try {
          const storedUserId = window.sessionStorage.getItem(RECOVERY_MARKER_KEY);
          const isSameRecoveryUser = Boolean(
            session?.user?.id && storedUserId === session.user.id
          );

          setRecoveryReady(isSameRecoveryUser);

          if (!isSameRecoveryUser) clearRecoveryMarker();
        } catch {
          setRecoveryReady(false);
        }

        return;
      }

      if (event === "SIGNED_IN" && recoveryEventReceived) return;

      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        clearRecoveryMarker();
        setRecoveryReady(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [mode]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (mode === "reset-password" && !recoveryReady) {
      setFeedback({
        kind: "error",
        text: "Chưa xác nhận được phiên khôi phục mật khẩu. Hãy mở trực tiếp liên kết mới nhất trong email.",
      });
      return;
    }

    if (!isSupabaseConfigured()) {
      setFeedback({ kind: "error", text: "Supabase Local chưa được cấu hình. Hãy kiểm tra .env.local." });
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const displayNameValue = form.get("display_name");
    const displayName = typeof displayNameValue === "string" ? displayNameValue.trim() : "";
    const confirmation = String(form.get("password_confirmation") ?? "");

    if ((mode === "register" || mode === "reset-password") && !passwordIsStrong(password)) {
      setFeedback({
        kind: "error",
        text: "Mật khẩu cần ít nhất 10 ký tự, gồm chữ thường, chữ hoa và chữ số.",
      });
      return;
    }

    if ((mode === "register" || mode === "reset-password") && password !== confirmation) {
      setFeedback({ kind: "error", text: "Mật khẩu xác nhận chưa khớp." });
      return;
    }

    if (mode === "register" && (!displayName || Array.from(displayName).length > 80)) {
      setFeedback({ kind: "error", text: "Tên hiển thị phải có từ 1 đến 80 ký tự." });
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ kind: "error", text: "Không thể khởi tạo kết nối Supabase. Kiểm tra .env.local." });
      return;
    }

    setPending(true);
    try {
      if (mode === "login") {
        clearRecoveryMarker();

        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setFeedback({ kind: "error", text: "Email hoặc mật khẩu không đúng, hoặc email chưa được xác minh." });
          return;
        }
        router.replace(returnTo);
        router.refresh();
        return;
      }

      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: authCallbackUrl("/verify-email"),
          },
        });
        if (error) {
          setFeedback({ kind: "error", text: "Không thể gửi yêu cầu đăng ký. Hãy kiểm tra thông tin và thử lại." });
          return;
        }
        if (data.session) {
          router.replace("/account/profile");
          router.refresh();
          return;
        }
        setFeedback({
          kind: "success",
          text: "Yêu cầu đăng ký đã được tiếp nhận. Nếu email có thể đăng ký, thư xác minh sẽ được gửi; với Supabase Local, hãy kiểm tra Mailpit.",
        });
        return;
      }

      if (mode === "verify-email") {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: authCallbackUrl("/verify-email") },
        });
        setFeedback({
          kind: error ? "info" : "success",
          text: error
            ? "Chưa thể gửi lại email lúc này. Vui lòng thử lại sau."
            : "Nếu email cần xác minh, hướng dẫn mới sẽ được gửi. Hãy kiểm tra Mailpit khi dùng Supabase Local.",
        });
        return;
      }

      if (mode === "forgot-password") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: new URL("/reset-password", window.location.origin).toString(),
        });
        setFeedback({
          kind: error ? "info" : "success",
          text: error
            ? "Chưa thể gửi yêu cầu lúc này. Vui lòng thử lại sau."
            : "Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email. Hãy kiểm tra Mailpit khi dùng Supabase Local.",
        });
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFeedback({
          kind: "error",
          text: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu một email mới.",
        });
        return;
      }
      clearRecoveryMarker();
      router.replace("/account/profile?password=updated");
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Dịch vụ xác thực tạm thời không phản hồi. Vui lòng thử lại." });
    } finally {
      setPending(false);
    }
  }

  if (!isSupabaseConfigured()) return <SupabaseSetupNotice />;

  return (
    <div className="auth-form-wrap">
      {mode === "reset-password" && !recoveryReady ? (
        <div className="auth-notice" role="status">
          <strong>Chưa phát hiện phiên khôi phục mật khẩu.</strong>
          <span>Hãy mở trực tiếp liên kết mới nhất trong email khôi phục. Nếu liên kết đã hết hạn, hãy yêu cầu gửi lại.</span>
          <Link href="/forgot-password">Yêu cầu liên kết mới</Link>
        </div>
      ) : (
      <form className="auth-form" onSubmit={handleSubmit}>
        {mode === "register" && (
          <label className="auth-field">
            <span>Tên hiển thị</span>
            <input name="display_name" type="text" autoComplete="name" minLength={1} maxLength={160} required />
          </label>
        )}

        {mode !== "reset-password" && (
          <label className="auth-field">
            <span>Email</span>
            <input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>
        )}

        {(mode === "login" || mode === "register" || mode === "reset-password") && (
          <label className="auth-field">
            <span>{mode === "reset-password" ? "Mật khẩu mới" : "Mật khẩu"}</span>
            <input
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={10}
              required
            />
            {mode !== "login" && <small>Ít nhất 10 ký tự, gồm chữ thường, chữ hoa và chữ số.</small>}
          </label>
        )}

        {(mode === "register" || mode === "reset-password") && (
          <label className="auth-field">
            <span>Xác nhận mật khẩu</span>
            <input name="password_confirmation" type="password" autoComplete="new-password" minLength={10} required />
          </label>
        )}

        {feedback && (
          <p className={`auth-feedback auth-feedback--${feedback.kind}`} role="status" aria-live="polite">
            {feedback.text}
          </p>
        )}

        <button className="button button--light auth-submit" type="submit" disabled={pending}>
          {pending
            ? "Đang xử lý..."
            : mode === "login"
              ? "Đăng nhập"
              : mode === "register"
                ? "Tạo tài khoản"
                : mode === "forgot-password"
                  ? "Gửi hướng dẫn"
                  : mode === "verify-email"
                    ? "Gửi lại email xác minh"
                    : "Cập nhật mật khẩu"}
        </button>
      </form>
      )}

      <nav className="auth-form-links" aria-label="Liên kết tài khoản">
        {mode === "login" && (
          <>
            <Link href="/forgot-password">Quên mật khẩu?</Link>
            <span>Chưa có tài khoản? <Link href="/register">Đăng ký</Link></span>
          </>
        )}
        {mode === "register" && (
          <>
            <span>Đã có tài khoản? <Link href="/login">Đăng nhập</Link></span>
            <Link href="/verify-email">Gửi lại email xác minh</Link>
          </>
        )}
        {mode === "forgot-password" && <Link href="/login">Quay lại đăng nhập</Link>}
        {mode === "reset-password" && <Link href="/forgot-password">Yêu cầu liên kết mới</Link>}
        {mode === "verify-email" && <Link href="/login">Quay lại đăng nhập</Link>}
      </nav>
    </div>
  );
}
