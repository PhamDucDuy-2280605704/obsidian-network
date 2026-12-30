import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

function isLegacyServiceRoleJwt(value: string): boolean {
  const segments = value.split(".");
  if (segments.length !== 3) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(segments[1], "base64url").toString("utf8"),
    ) as { role?: unknown; exp?: unknown };

    return payload.role === "service_role" &&
      typeof payload.exp === "number" &&
      payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function createSupabaseServiceRoleClient() {
  const config = getSupabasePublicConfig();
  // Supabase recommends sb_secret_ keys for server-side access. Keep the
  // legacy variable as a migration fallback for existing deployments.
  const serviceKey = process.env.SUPABASE_SECRET_KEY?.trim()
    || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const isServerKey = Boolean(
    serviceKey &&
    (serviceKey.startsWith("sb_secret_") || isLegacyServiceRoleJwt(serviceKey)),
  );

  if (!config || !serviceKey || !isServerKey) return null;

  return createClient(config.url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
