import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const json = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  if (!body || typeof body !== "object") return json({ error: "Email and password are required." }, 400);
  const email = typeof (body as {email?:unknown}).email === "string" ? (body as {email:string}).email.trim().toLowerCase() : "";
  const password = typeof (body as {password?:unknown}).password === "string" ? (body as {password:string}).password : "";
  if (!email || !password || email.length > 254 || password.length > 1024) return json({ error: "Email and password are required." }, 400);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return json({ error: "Authentication service unavailable." }, 503);
  await supabase.auth.signOut({ scope: "local" });

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return json({ error: "Email confirmation is required.", code: "email_not_confirmed" }, 401);
    }
    return json({ error: "Email or password is incorrect.", code: "invalid_credentials" }, 401);
  }

  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) {
    await supabase.auth.signOut({ scope: "local" });
    return json({ error: "Could not verify account role." }, 503);
  }
  if (isAdmin === true) {
    await supabase.auth.signOut({ scope: "local" });
    return json({
      error: "Platform Admin accounts must sign in at /admin/login.",
      code: "platform_admin_portal_required",
    }, 403);
  }
  const { data: { user } } = await supabase.auth.getUser();
  return json({ user: user ? { id: user.id, email: user.email } : null, portal: "user" }, 200);
}
