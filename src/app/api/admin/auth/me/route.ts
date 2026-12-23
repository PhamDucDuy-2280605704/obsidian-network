import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/portal-route-guards";

export async function GET() {
  const result = await requireAdmin();
  if ("response" in result) return result.response;
  return NextResponse.json(
    { user: { id: result.user.id, email: result.user.email }, portal: "admin" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
