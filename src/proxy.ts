import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { ADMIN_AUTH_COOKIE, USER_AUTH_COOKIE } from "@/lib/supabase/session";

function nextWithCookies(request: NextRequest, response: NextResponse, destination: string) {
  const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
  for (const cookie of response.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

function createPortalClient(
  request: NextRequest,
  cookieName: string,
  onResponse: (response: NextResponse) => void,
) {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  let response = NextResponse.next({ request });
  const client = createServerClient(config.url, config.publishableKey, {
    cookieOptions: { name: cookieName, path: "/", sameSite: "lax", secure: request.nextUrl.protocol === "https:" },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
        onResponse(response);
      },
    },
  });
  onResponse(response);
  return client;
}

// WORKSPACE_MEMBERSHIP_404_RESPONSE_HELPER
const WORKSPACE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function workspaceNotFoundResponse(request: NextRequest, response: NextResponse) {
  // Run in Proxy before loading.tsx / Suspense / Cache Components can commit a streamed 200.
  const notFoundResponse = NextResponse.rewrite(
    new URL("/__workspace_access_not_found__", request.url),
    { status: 404 },
  );

  // Preserve any refreshed Supabase session cookies produced by getClaims().
  const headersWithCookieReader = response.headers as Headers & { getSetCookie?: () => string[] };
  const getSetCookie = headersWithCookieReader.getSetCookie;
  if (typeof getSetCookie === "function") {
    for (const cookie of getSetCookie.call(headersWithCookieReader)) {
      notFoundResponse.headers.append("set-cookie", cookie);
    }
  } else {
    const cookie = response.headers.get("set-cookie");
    if (cookie) notFoundResponse.headers.set("set-cookie", cookie);
  }
  return notFoundResponse;
}

function isUserProtectedPath(pathname: string) {
  return pathname === "/overview"
    || pathname.startsWith("/overview/")
    || pathname === "/dashboard"
    || pathname.startsWith("/dashboard/")
    || pathname === "/workspace"
    || pathname.startsWith("/workspace/")
    || pathname === "/workspaces"
    || pathname.startsWith("/workspaces/")
    || pathname === "/profile"
    || pathname.startsWith("/profile/")
    || pathname === "/account"
    || pathname.startsWith("/account/")
    || pathname === "/notifications"
    || pathname.startsWith("/notifications/")
    || pathname === "/workspace-invitations/accept";
}

function canonicalUserPath(pathname: string, search: string) {
  if (pathname === "/dashboard") return `/overview${search}`;
  if (pathname === "/workspaces") return `/workspace${search}`;
  const legacyWorkspaceDetail = pathname.match(/^\/workspaces\/([^/]+)(\/.*[^/])?\/?$/);
  if (legacyWorkspaceDetail) return `/workspace/${legacyWorkspaceDetail[1]}${legacyWorkspaceDetail[2] ?? ""}${search}`;
  if (pathname === "/account/profile") return `/profile${search}`;
  return null;
}

export async function proxy(request: NextRequest) {
  // Local development has one canonical browser origin: http://localhost:3000.
  if (process.env.NODE_ENV !== "production" && request.nextUrl.hostname !== "localhost") {
    const localUrl = request.nextUrl.clone();
    localUrl.hostname = "localhost";
    return NextResponse.redirect(localUrl, 308);
  }
  const pathname = request.nextUrl.pathname;
  const search = request.nextUrl.search;
  const canonical = canonicalUserPath(pathname, search);
  if (canonical) return NextResponse.redirect(new URL(canonical, request.url), 308);

  // Public CSP diagnostics must not trigger an unrelated Supabase session refresh.
  if (pathname === "/api/security/csp-report") return NextResponse.next({ request });

  const adminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const adminLoginRoute = pathname === "/admin/login";
  const userProtectedRoute = isUserProtectedPath(pathname);
  const config = getSupabasePublicConfig();
  if (!config) {
    // Fail closed for private routes even when environment configuration is missing.
    if (adminRoute && !adminLoginRoute) {
      return NextResponse.redirect(new URL("/admin/login?status=setup", request.url));
    }
    if (userProtectedRoute) {
      return NextResponse.redirect(new URL("/login?status=setup", request.url));
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  if (adminRoute) {
    const adminClient = createPortalClient(request, ADMIN_AUTH_COOKIE, (value) => { response = value; });
    if (!adminClient) return NextResponse.next({ request });

    try {
      const { data: { user }, error } = await adminClient.auth.getUser();
      if (adminLoginRoute) {
        if (!error && user) {
          const { data: allowed, error: roleError } = await adminClient.rpc("current_user_is_platform_admin");
          if (!roleError && allowed === true) return nextWithCookies(request, response, "/admin");
          await adminClient.auth.signOut({ scope: "local" });
        }
        return response;
      }

      if (error || !user) {
        const next = `${pathname}${search}`;
        return nextWithCookies(request, response, `/admin/login?next=${encodeURIComponent(next)}`);
      }

      const { data: allowed, error: roleError } = await adminClient.rpc("current_user_is_platform_admin");
      if (roleError || allowed !== true) {
        await adminClient.auth.signOut({ scope: "local" });
        return nextWithCookies(request, response, "/admin/login?status=denied");
      }
      return response;
    } catch {
      return nextWithCookies(request, response, "/admin/login?status=auth-unavailable");
    }
  }

  if (userProtectedRoute) {
    const userClient = createPortalClient(request, USER_AUTH_COOKIE, (value) => { response = value; });
    if (!userClient) return NextResponse.redirect(new URL("/login?status=setup", request.url));

    try {
      // Kiểm tra chữ ký JWT tại chỗ để bớt một lượt gọi mạng; trang vẫn gọi getUser()
      const { data, error } = await userClient.auth.getClaims();
      if (error || !data?.claims) {
        const next = `${pathname}${search}`;
        return nextWithCookies(request, response, `/login?next=${encodeURIComponent(next)}`);
      }

      // Chạy song song hai truy vấn để bớt một lượt chờ mạng; kết quả admin vẫn được xét trước.
      const workspaceMatch = pathname.match(/^\/workspace\/([^/]+)\/?$/i);
      const userId = data.claims.sub;
      const [{ data: isPlatformAdmin, error: roleError }, membershipResult] = await Promise.all([
        userClient.rpc("current_user_is_platform_admin"),
        workspaceMatch && WORKSPACE_ID_PATTERN.test(workspaceMatch[1]) && typeof userId === "string"
          ? userClient.from("workspace_members").select("role").eq("workspace_id", workspaceMatch[1]).eq("user_id", userId).maybeSingle()
          : null,
      ]);
      if (roleError) {
        await userClient.auth.signOut({ scope: "local" });
        return nextWithCookies(request, response, "/login?status=auth-unavailable");
      }
      if (isPlatformAdmin === true) {
        await userClient.auth.signOut({ scope: "local" });
        return nextWithCookies(request, response, "/admin/login?status=user-portal-denied");
      }

      // WORKSPACE_MEMBERSHIP_404_PREFLIGHT: validate Workspace membership before Next.js starts streaming the route.
      if (workspaceMatch) {
        const workspaceId = workspaceMatch[1];
        if (!WORKSPACE_ID_PATTERN.test(workspaceId)) {
          return workspaceNotFoundResponse(request, response);
        }

        if (typeof userId !== "string" || !membershipResult) {
          const next = pathname + search;
          return nextWithCookies(request, response, "/login?next=" + encodeURIComponent(next));
        }

        const { data: membership, error: membershipError } = membershipResult;

        // Fail closed when membership cannot be verified; never render the protected page.
        if (membershipError) {
          return NextResponse.json(
            { error: "Workspace access could not be verified" },
            { status: 503 },
          );
        }
        if (!membership || !["owner", "member", "viewer"].includes(membership.role)) {
          return workspaceNotFoundResponse(request, response);
        }
      }
      return response;
    } catch {
      return nextWithCookies(request, response, "/login?status=auth-unavailable");
    }
  }

  // Refresh the independent User Portal cookie on public/auth pages without reading the Admin cookie.
  const userClient = createPortalClient(request, USER_AUTH_COOKIE, (value) => { response = value; });
  if (userClient) {
    try {
      await userClient.auth.getClaims();
    } catch {
      // Public routes remain available when Supabase Auth is offline.
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
