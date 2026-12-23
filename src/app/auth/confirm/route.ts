import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { safeInternalPath } from "@/lib/auth/redirects";
import { DEFAULT_RETURN_PATH } from "@/lib/auth/return-path";
import { USER_AUTH_COOKIE } from "@/lib/supabase/session";

// Route xác minh email đăng ký. Hỗ trợ hai kiểu liên kết:
// 1) `token_hash` + `type` (mẫu email tùy chỉnh): xác minh bằng verifyOtp, không phụ thuộc trình duyệt đã đăng ký.
// 2) `code` (mẫu email mặc định, luồng PKCE): đổi mã lấy phiên, cần cookie code-verifier của trình duyệt đã đăng ký.
const SIGNUP_OTP_TYPES = new Set<string>(["email", "signup"]);
const FAILURE_PATH = "/verify-email?status=invalid";

function redirectNoStore(destination: URL) {
  const response = NextResponse.redirect(destination, { status: 303 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Chỉ cho phép đích nội bộ hợp lệ và không quay lại chính các route xác thực.
function safeConfirmDestination(value: string | null): string {
  const path = safeInternalPath(value, DEFAULT_RETURN_PATH);
  return path.startsWith("/auth/") ? DEFAULT_RETURN_PATH : path;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const code = requestUrl.searchParams.get("code");
  const successUrl = new URL(safeConfirmDestination(requestUrl.searchParams.get("next")), request.url);
  const failureUrl = new URL(FAILURE_PATH, request.url);
  const config = getSupabasePublicConfig();

  if (!config) return redirectNoStore(failureUrl);

  const hasTokenHash = Boolean(tokenHash) && type !== null && SIGNUP_OTP_TYPES.has(type);
  if (!hasTokenHash && !code) {
    console.error("[auth/confirm] Thiếu tham số xác minh hợp lệ (token_hash+type hoặc code).");
    return redirectNoStore(failureUrl);
  }

  let response = NextResponse.redirect(successUrl, { status: 303 });

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookieOptions: {
      name: USER_AUTH_COOKIE,
      path: "/",
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

        response = NextResponse.redirect(successUrl, { status: 303 });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });

        Object.entries(headers ?? {}).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  try {
    const { error } = hasTokenHash
      ? await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash as string })
      : await supabase.auth.exchangeCodeForSession(code as string);

    if (error) {
      // Chỉ ghi tên/mã lỗi, không ghi token hay mã xác thực.
      console.error(`[auth/confirm] ${hasTokenHash ? "verifyOtp" : "exchangeCodeForSession"} thất bại:`, error.code ?? error.name);
      return redirectNoStore(failureUrl);
    }
  } catch {
    console.error("[auth/confirm] Không kết nối được dịch vụ xác thực.");
    return redirectNoStore(failureUrl);
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
