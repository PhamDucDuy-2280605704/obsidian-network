import { NextResponse } from "next/server";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseAdminServerClient();
  if (supabase) await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true, portal: "admin" }, { headers: { "Cache-Control": "no-store" } });
}
