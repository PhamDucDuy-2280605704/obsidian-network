import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { safeAuthCallbackPath } from "@/lib/auth/redirects";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = safeAuthCallbackPath(requestUrl.searchParams.get("next"));
  const successUrl = new URL(nextPath, request.url);
  const failureUrl = new URL("/verify-email?status=invalid", request.url);
  const config = getSupabasePublicConfig();

  if (!code || !config) {
    return NextResponse.redirect(failureUrl, { status: 303 });
  }

  let response = NextResponse.redirect(successUrl, { status: 303 });
  const supabase = createServerClient(config.url, config.publishableKey, {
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

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(failureUrl, { status: 303 });

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
