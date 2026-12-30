"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { authLink, DEFAULT_RETURN_PATH } from "@/lib/auth/return-path";
import { isLocalSupabase } from "@/lib/supabase/local";
import { SupabaseSetupNotice } from "@/components/auth/supabase-setup-notice";
import { DisplayNameInput } from "@/components/auth/display-name-input";
import { isValidDisplayName, normalizeDisplayName } from "@/lib/account/display-name";

type AuthMode = "login" | "register" | "forgot-password" | "reset-password" | "verify-email";
type Feedback = {
  kind: "success" | "error" | "info";
  text: string;
  actionHref?: string;
  actionLabel?: string;
} | null;
type AuthErrorCode = { code?: string | null };

function authConfirmUrl(returnTo: string): string {
  const confirm = new URL("/auth/confirm", window.location.origin);
  const next = returnTo.includes("?") || returnTo.includes("#") ? DEFAULT_RETURN_PATH : returnTo;
  confirm.searchParams.set("next", next);
  return confirm.toString();
}

function passwordIsStrong(password: string): boolean {
  return password.length >= 10 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password);
}

function isEmailNotConfirmed(error: AuthErrorCode | null | undefined): boolean {
  return error?.code === "email_not_confirmed";
}

function pendingSignupMessage(localMail: boolean): string {
  return localMail
    ? "Tài khoản đã được tạo. Hãy mở email xác minh trong Mailpit để hoàn tất đăng ký."
    : "Tài khoản đã được tạo. Supabase đã tiếp nhận yêu cầu gửi email xác minh. Hãy kiểm tra hộp thư và mục Spam trước khi đăng ký lại.";
}

function registrationErrorMessage(code: string | undefined): string {
  switch (code) {
    case "weak_password":
      return "Mật khẩu chưa đáp ứng yêu cầu bảo mật. Hãy dùng ít nhất 10 ký tự gồm chữ thường, chữ hoa và chữ số.";
    case "email_address_invalid":
      return "Địa chỉ email không hợp lệ. Hãy kiểm tra lại email.";
    case "email_provider_disabled":
      return "Đăng ký bằng email hiện đang bị tắt trong Supabase Auth.";
    case "email_address_not_authorized":
      return "Supabase Hosted chưa cho phép gửi email xác minh tới địa chỉ này. Hãy kiểm tra cấu hình SMTP hoặc danh sách email được phép.";
    case "over_email_send_rate_limit":
      return "Supabase đang giới hạn số email xác minh được gửi. Hãy đợi rồi yêu cầu gửi lại.";
    case "email_exists":
    case "user_already_exists":
      return "Email này đã có tài khoản. Hãy đăng nhập hoặc yêu cầu gửi lại email xác minh.";
    default:
      return "Supabase Auth chưa hoàn tất yêu cầu đăng ký. Hãy kiểm tra Authentication → Users trước khi thử đăng ký lại.";
  }
}

const RECOVERY_MARKER_KEY = "obsidian:password-recovery-user";

function clearRecoveryMarker() {
  try {
    window.sessionStorage.removeItem(RECOVERY_MARKER_KEY);
  } catch {
    // Storage may be unavailable; the Auth event remains the primary signal.
  }
}

export function AuthForm({
  mode,
  returnTo = "/overview",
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
          // The current recovery event still enables the form.
        }
        setRecoveryReady(true);
        return;
      }

      if (event === "INITIAL_SESSION") {
        try {
          const storedUserId = window.sessionStorage.getItem(RECOVERY_MARKER_KEY);
          const sameUser = Boolean(session?.user?.id && storedUserId === session.user.id);
          setRecoveryReady(sameUser);
          if (!sameUser) clearRecoveryMarker();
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
      setFeedback({ kind: "error", text: "Chưa xác nhận được phiên khôi phục mật khẩu. Hãy mở trực tiếp liên kết mới nhất trong email." });
      return;
    }

    if (!isSupabaseConfigured()) {
      setFeedback({ kind: "error", text: "Supabase chưa được cấu hình. Hãy kiểm tra .env.local." });
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const displayNameValue = form.get("display_name");
    const displayName = typeof displayNameValue === "string" ? normalizeDisplayName(displayNameValue) : "";
    const confirmation = String(form.get("password_confirmation") ?? "");

    if ((mode === "register" || mode === "reset-password") && !passwordIsStrong(password)) {
      setFeedback({ kind: "error", text: "Mật khẩu cần ít nhất 10 ký tự, gồm chữ thường, chữ hoa và chữ số." });
      return;
    }
    if ((mode === "register" || mode === "reset-password") && password !== confirmation) {
      setFeedback({ kind: "error", text: "Mật khẩu xác nhận chưa khớp." });
      return;
    }
    if (mode === "register" && !isValidDisplayName(displayName)) {
      setFeedback({ kind: "error", text: "Tên hiển thị phải có từ 1 đến 80 ký tự Unicode." });
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ kind: "error", text: "Không thể khởi tạo kết nối Supabase. Hãy kiểm tra .env.local." });
      return;
    }

    const localMail = isLocalSupabase();
    setPending(true);

    try {
      if (mode === "login") {
        clearRecoveryMarker();
        const { data: signInData, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (isEmailNotConfirmed(error)) {
            setFeedback({
              kind: "info",
              text: "Mật khẩu chính xác nhưng email chưa được xác minh. Hãy xác minh email trước khi đăng nhập.",
              actionHref: "/verify-email",
              actionLabel: "Gửi lại email xác minh",
            });
            return;
          }
          setFeedback({ kind: "error", text: "Email hoặc mật khẩu không đúng. Hãy kiểm tra lại thông tin đăng nhập." });
          return;
        }

        // Role authorization stays on the server; the browser never calls a SECURITY DEFINER RPC directly.
        const roleResponse = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        const roleResult = await roleResponse.json().catch(() => null) as {
          portal?: string;
          user?: { id?: string };
        } | null;
        if (roleResponse.status === 403) {
          await supabase.auth.signOut({ scope: "local" });
          setFeedback({ kind: "error", text: "Đây là tài khoản quản trị. Vui lòng đăng nhập tại /admin/login." });
          return;
        }
        if (!roleResponse.ok || roleResult?.portal !== "user" || roleResult.user?.id !== signInData.user?.id) {
          await supabase.auth.signOut({ scope: "local" });
          setFeedback({ kind: "error", text: "Không thể xác minh vai trò tài khoản. Vui lòng thử lại." });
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
            emailRedirectTo: authConfirmUrl(returnTo),
          },
        });

        if (error) {
          const canReconcile = new Set([
            "email_exists",
            "user_already_exists",
            "email_address_not_authorized",
            "over_email_send_rate_limit",
            "unexpected_failure",
          ]).has(error.code ?? "");

          if (canReconcile) {
            const { data: existingAccount, error: inspectionError } =
              await supabase.auth.signInWithPassword({ email, password });

            if (isEmailNotConfirmed(inspectionError)) {
              setFeedback({
                kind: "success",
                text: "Tài khoản đã được tạo trong Supabase nhưng email chưa xác minh. Hãy yêu cầu gửi lại email xác minh để hoàn tất đăng ký.",
                actionHref: "/verify-email",
                actionLabel: "Gửi lại email xác minh",
              });
              return;
            }

            if (!inspectionError && existingAccount.user) {
              await supabase.auth.signOut({ scope: "local" });
              setFeedback({
                kind: "info",
                text: "Email này đã có tài khoản được xác minh. Hãy đăng nhập thay vì đăng ký lại.",
                actionHref: "/login",
                actionLabel: "Đăng nhập",
              });
              return;
            }
          }

          setFeedback({
            kind: error.code === "over_email_send_rate_limit" ? "info" : "error",
            text: registrationErrorMessage(error.code),
            actionHref: error.code === "email_exists" || error.code === "user_already_exists" ? "/login" : undefined,
            actionLabel: error.code === "email_exists" || error.code === "user_already_exists" ? "Đăng nhập" : undefined,
          });
          return;
        }

        if (data.user?.identities && data.user.identities.length === 0) {
          setFeedback({
            kind: "info",
            text: "Email này có thể đã được đăng ký trước đó. Hãy đăng nhập hoặc yêu cầu gửi lại email xác minh.",
            actionHref: "/login",
            actionLabel: "Đăng nhập",
          });
          return;
        }

        if (data.session) {
          router.replace(returnTo);
          router.refresh();
          return;
        }

        if (!data.user) {
          setFeedback({
            kind: "info",
            text: "Supabase đã tiếp nhận yêu cầu nhưng không trả về thông tin tài khoản. Hãy kiểm tra Authentication → Users và hộp thư trước khi thử đăng ký lại.",
            actionHref: "/verify-email",
            actionLabel: "Gửi lại email xác minh",
          });
          return;
        }

        setFeedback({
          kind: "success",
          text: pendingSignupMessage(localMail),
          actionHref: "/verify-email",
          actionLabel: "Gửi lại email xác minh",
        });
        return;
      }

      if (mode === "verify-email") {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: authConfirmUrl(returnTo) },
        });
        setFeedback({
          kind: error ? "info" : "success",
          text: error
            ? "Chưa thể gửi lại email lúc này. Vui lòng kiểm tra địa chỉ email và thử lại sau."
            : localMail
              ? "Nếu email cần xác minh, hướng dẫn mới sẽ được gửi. Hãy kiểm tra Mailpit khi dùng Supabase Local."
              : "Nếu email cần xác minh, hướng dẫn mới sẽ được gửi tới hộp thư của bạn. Hãy kiểm tra cả mục Spam.",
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
            : localMail
              ? "Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email. Hãy kiểm tra Mailpit khi dùng Supabase Local."
              : "Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi tới hộp thư của bạn. Hãy kiểm tra cả mục Spam.",
        });
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFeedback({ kind: "error", text: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu một email mới." });
        return;
      }

      clearRecoveryMarker();
      router.replace("/account/profile?password=updated");
      router.refresh();
    } catch {
      if (mode === "login") {
        try { await supabase.auth.signOut({ scope: "local" }); } catch { /* fail closed if the role endpoint was unavailable */ }
      }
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
              <DisplayNameInput />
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
              {feedback.actionHref && feedback.actionLabel && (
                <> {" "}<Link href={feedback.actionHref}>{feedback.actionLabel}</Link></>
              )}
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
            <span>Chưa có tài khoản? <Link href={authLink("/register", returnTo)}>Đăng ký</Link></span>
          </>
        )}
        {mode === "register" && (
          <>
            <span>Đã có tài khoản? <Link href={authLink("/login", returnTo)}>Đăng nhập</Link></span>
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
