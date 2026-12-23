import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { safeAuthCallbackPath } from "@/lib/auth/redirects";
import { USER_AUTH_COOKIE } from "@/lib/supabase/session";

function redirectNoStore(destination: URL) {
  const response = NextResponse.redirect(destination, { status: 303 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = safeAuthCallbackPath(requestUrl.searchParams.get("next"));
  const successUrl = new URL(nextPath, request.url);
  const failurePath = nextPath === "/reset-password"
    ? "/reset-password?status=invalid"
    : "/verify-email?status=invalid";
  const failureUrl = new URL(failurePath, request.url);
  const config = getSupabasePublicConfig();

  if (!code || !config) return redirectNoStore(failureUrl);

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
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth/callback] Code exchange failed:", error.code ?? error.name);
      return redirectNoStore(failureUrl);
    }
  } catch {
    console.error("[auth/callback] Auth service is unavailable.");
    return redirectNoStore(failureUrl);
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
