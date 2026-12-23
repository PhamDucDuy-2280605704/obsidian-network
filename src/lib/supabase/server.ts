import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { ADMIN_AUTH_COOKIE, USER_AUTH_COOKIE } from "@/lib/supabase/session";

async function createSessionClient(cookieName: string) {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: { name: cookieName, path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot always write cookies. The root proxy refreshes them.
        }
      },
    },
  });
}

/** User Portal session. Its cookie name is intentionally distinct from the Admin Portal. */
export function createSupabaseServerClient() {
  return createSessionClient(USER_AUTH_COOKIE);
}

/** Admin Portal session. Never reads or writes the User Portal cookie. */
export function createSupabaseAdminServerClient() {
  return createSessionClient(ADMIN_AUTH_COOKIE);
}
