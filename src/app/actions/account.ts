
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function requireCurrentUser(
  nextPath: "/account/profile" | "/account/deletion-request" = "/account/profile",
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?status=setup");

  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) redirect("/login?status=auth-unavailable");
  if (isAdmin === true) redirect("/admin/login?status=user-portal-denied");

  return { supabase, user };
}

export async function signOutAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();

  // Reject a form rendered under another user session.
  if (formData.get("expected_user_id") !== user.id) {
    redirect("/account/profile?status=session-changed");
  }

  let signOutFailed = false;

  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    signOutFailed = Boolean(error);
  } catch {
    signOutFailed = true;
  }

  if (signOutFailed) {
    redirect("/account/profile?status=signout-error");
  }

  redirect("/login");
}

export async function updateProfileAction(formData: FormData) {
  const rawDisplayName = formData.get("display_name");
  const displayName =
    typeof rawDisplayName === "string" ? rawDisplayName.trim() : "";

  if (!displayName || Array.from(displayName).length > 80) {
    redirect("/account/profile?status=invalid");
  }

  const { supabase, user } = await requireCurrentUser();

  // The submitted profile form must belong to the current authenticated user.
  if (formData.get("expected_user_id") !== user.id) {
    redirect("/account/profile?status=session-changed");
  }

  const { data: updatedProfile, error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !updatedProfile) {
    redirect("/account/profile?status=save-error");
  }

  revalidatePath("/account/profile");
  redirect("/account/profile?status=saved");
}

export async function requestAccountDeletionAction(formData: FormData) {
  if (formData.get("confirm_request") !== "yes") {
    redirect("/account/deletion-request?status=confirmation-required");
  }

  const { supabase, user } = await requireCurrentUser(
    "/account/deletion-request",
  );

  // Do not accept a deletion form rendered for a different user.
  if (formData.get("expected_user_id") !== user.id) {
    redirect("/account/deletion-request?status=session-changed");
  }

  const { error } = await supabase
    .from("account_deletion_requests")
    .insert({ user_id: user.id });

  if (error?.code === "23505") {
    redirect("/account/deletion-request?status=already-pending");
  }

  if (error) {
    redirect("/account/deletion-request?status=error");
  }

  revalidatePath("/account/deletion-request");
  redirect("/account/deletion-request?status=requested");
}
