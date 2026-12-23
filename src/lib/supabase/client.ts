"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { ADMIN_AUTH_COOKIE, USER_AUTH_COOKIE } from "@/lib/supabase/session";

function createSessionBrowserClient(cookieName: string) {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  return createBrowserClient(config.url, config.publishableKey, {
    cookieOptions: { name: cookieName, path: "/", sameSite: "lax", secure: window.location.protocol === "https:" },
    isSingleton: false,
  });
}

export function createSupabaseBrowserClient() {
  return createSessionBrowserClient(USER_AUTH_COOKIE);
}

export function createSupabaseAdminBrowserClient() {
  return createSessionBrowserClient(ADMIN_AUTH_COOKIE);
}
