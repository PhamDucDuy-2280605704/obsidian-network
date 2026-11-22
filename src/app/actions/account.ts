"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function requireCurrentUser() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?status=setup");

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?next=%2Faccount%2Fprofile");
  return { supabase, user };
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

export async function updateProfileAction(formData: FormData) {
  const displayName = String(formData.get("display_name") ?? "").trim();
  if (!displayName || displayName.length > 80) redirect("/account/profile?status=invalid");

  const { supabase, user } = await requireCurrentUser();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", user.id);

  if (error) redirect("/account/profile?status=save-error");
  revalidatePath("/account/profile");
  redirect("/account/profile?status=saved");
}

export async function requestAccountDeletionAction(formData: FormData) {
  if (formData.get("confirm_request") !== "yes") {
    redirect("/account/deletion-request?status=confirmation-required");
  }

  const { supabase, user } = await requireCurrentUser();
  const { error } = await supabase
    .from("account_deletion_requests")
    .insert({ user_id: user.id });

  if (error?.code === "23505") {
    redirect("/account/deletion-request?status=already-pending");
  }
  if (error) redirect("/account/deletion-request?status=error");

  revalidatePath("/account/deletion-request");
  redirect("/account/deletion-request?status=requested");
}
