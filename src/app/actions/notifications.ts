"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NOTIFICATION_FILTERS = new Set(["all", "unread", "read", "invitations", "workspace", "security", "system"]);

async function requireUser(nextPath: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?status=setup");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) redirect("/login?status=auth-unavailable");
  if (isAdmin === true) redirect("/admin/login?status=user-portal-denied");
  return { supabase, user };
}

function expectedUser(formData: FormData, userId: string, path: string) {
  if (formData.get("expected_user_id") !== userId) {
    redirect(`${path}?status=session-changed`);
  }
}

function notificationReturnPath(formData: FormData): string {
  const requestedFilter = String(formData.get("return_filter") ?? "all");
  const filter = NOTIFICATION_FILTERS.has(requestedFilter) ? requestedFilter : "all";
  return `/notifications?filter=${filter}`;
}

export async function markNotificationReadAction(formData: FormData) {
  const path = "/notifications";
  const { supabase, user } = await requireUser(path);
  expectedUser(formData, user.id, path);
  const notificationId = String(formData.get("notification_id") ?? "").trim();
  if (!UUID_PATTERN.test(notificationId)) redirect(`${notificationReturnPath(formData)}&status=invalid-notification`);

  const { data, error } = await supabase.rpc("mark_notification_read", {
    p_notification_id: notificationId,
  });
  if (error || data !== true) redirect(`${notificationReturnPath(formData)}&status=notification-read-error`);
  revalidatePath(path);
  revalidatePath("/overview");
  revalidatePath("/dashboard");
  redirect(notificationReturnPath(formData));
}

export async function markAllNotificationsReadAction(formData: FormData) {
  const path = "/notifications";
  const { supabase, user } = await requireUser(path);
  expectedUser(formData, user.id, path);

  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) redirect(`${notificationReturnPath(formData)}&status=notification-read-error`);
  revalidatePath(path);
  revalidatePath("/overview");
  revalidatePath("/dashboard");
  redirect(notificationReturnPath(formData));
}

export async function updateNotificationPreferencesAction(formData: FormData) {
  const path = "/notifications/preferences";
  const { supabase, user } = await requireUser(path);
  expectedUser(formData, user.id, path);

  const invitationUpdatesEnabled = formData.get("invitation_updates_enabled") === "on";
  const workspaceActivityEnabled = formData.get("workspace_activity_enabled") === "on";
  const { error } = await supabase.from("notification_preferences").upsert({
    user_id: user.id,
    invitation_updates_enabled: invitationUpdatesEnabled,
    workspace_activity_enabled: workspaceActivityEnabled,
  }, { onConflict: "user_id" });

  if (error) redirect(`${path}?status=save-error`);
  revalidatePath(path);
  revalidatePath("/notifications");
  redirect(`${path}?status=saved`);
}

export async function markSystemNotificationReadAction(formData: FormData) {
  const path = "/notifications";
  const { supabase, user } = await requireUser(path);
  expectedUser(formData, user.id, path);
  const notificationId = String(formData.get("notification_id") ?? "").trim();
  if (!UUID_PATTERN.test(notificationId)) redirect(`${notificationReturnPath(formData)}&status=invalid-notification`);
  const { data, error } = await supabase.rpc("mark_my_system_notification_read", {
    p_notification_id: notificationId,
  });
  if (error || data !== true) redirect(`${notificationReturnPath(formData)}&status=notification-read-error`);
  revalidatePath(path);
  revalidatePath("/overview");
  redirect(notificationReturnPath(formData));
}
