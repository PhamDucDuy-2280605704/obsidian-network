import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/portal-route-guards";

export async function GET() {
  const result = await requireUser();
  if ("response" in result) return result.response;
  return NextResponse.json(
    { user: { id: result.user.id, email: result.user.email }, portal: "user" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
