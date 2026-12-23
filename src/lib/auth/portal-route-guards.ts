import { NextResponse } from "next/server";
import { createSupabaseServerClient, createSupabaseAdminServerClient } from "@/lib/supabase/server";

const json = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function requireUser() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: json({ error: "Authentication service unavailable." }, 503) };

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: json({ error: "User authentication required." }, 401) };

  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) return { response: json({ error: "Could not verify User Portal role." }, 503) };
  if (isAdmin === true) {
    await supabase.auth.signOut({ scope: "local" });
    return { response: json({ error: "Platform Admin accounts must use the Admin Portal." }, 403) };
  }

  return { supabase, user };
}

export async function requireAdmin() {
  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) return { response: json({ error: "Authentication service unavailable." }, 503) };

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: json({ error: "Admin authentication required." }, 401) };

  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) return { response: json({ error: "Could not verify Admin Portal role." }, 503) };
  if (isAdmin !== true) {
    await supabase.auth.signOut({ scope: "local" });
    return { response: json({ error: "This account is not a Platform Admin." }, 403) };
  }

  return { supabase, user };
}
