"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { USER_AUTH_COOKIE } from "@/lib/supabase/session";

/**
 * The browser owns only the User Portal session. Admin login uses the
 * server-side /api/admin/auth/login route so it cannot create another
 * GoTrueClient in the same browser context or share User session storage.
 */
export function createSupabaseBrowserClient() {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  return createBrowserClient(config.url, config.publishableKey, {
    cookieOptions: {
      name: USER_AUTH_COOKIE,
      path: "/",
      sameSite: "lax",
      secure: window.location.protocol === "https:",
    },
    isSingleton: true,
  });
}
