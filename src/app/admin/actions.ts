"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

async function requireAdmin() {
  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) redirect("/admin/login?status=setup");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/admin/login");
  const { data: allowed, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError || allowed !== true) redirect("/admin/login?status=denied");
  const service = createSupabaseServiceRoleClient();
  if (!service) redirect("/admin?status=service-unavailable");
  return { user, service };
}

async function writeAdminLog(service: NonNullable<ReturnType<typeof createSupabaseServiceRoleClient>>, actorId: string, action: string, targetId: string | null, detail: Record<string, unknown> = {}) {
  await service.from("platform_admin_action_logs").insert({
    actor_admin_id: actorId,
    action,
    target_user_id: targetId,
    detail,
  });
}

export async function adminSignOutAction(formData: FormData) {
  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) redirect("/admin/login");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || formData.get("expected_admin_id") !== user.id) redirect("/admin/login?status=session-changed");
  const { data: allowed, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError || allowed !== true) redirect("/admin/login?status=denied");
  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
  if (signOutError) redirect("/admin?status=signout-error");
  redirect("/admin/login?signed-out=1");
}

export async function adminUpdateUserStatusAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(targetId) || !["active", "locked"].includes(status)) redirect("/admin/users?status=invalid");
  if (targetId === user.id && status === "locked") redirect("/admin/users?status=cannot-lock-self");

  const { error } = await service.auth.admin.updateUserById(targetId, {
    ban_duration: status === "locked" ? "876000h" : "none",
  });
  if (error) redirect("/admin/users?status=update-error");
  await writeAdminLog(service, user.id, status === "locked" ? "user_locked" : "user_unlocked", targetId);
  revalidatePath("/admin/users");
  redirect(`/admin/users?status=${status === "locked" ? "locked" : "unlocked"}`);
}

export async function adminSetUserAdminAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "");
  const makeAdmin = formData.get("make_admin") === "yes";
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) redirect("/admin/users?status=invalid");
  if (targetId === user.id && !makeAdmin) redirect("/admin/users?status=cannot-demote-self");

  if (makeAdmin) {
    const { error } = await service.from("platform_admins").upsert({ user_id: targetId, granted_by: user.id }, { onConflict: "user_id" });
    if (error) redirect("/admin/users?status=role-error");
  } else {
    const { error } = await service.from("platform_admins").delete().eq("user_id", targetId);
    if (error) redirect("/admin/users?status=role-error");
  }
  await writeAdminLog(service, user.id, makeAdmin ? "platform_admin_granted" : "platform_admin_revoked", targetId);
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  redirect("/admin/users?status=role-updated");
}

export async function adminDeleteUserAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) redirect("/admin/users?status=invalid");
  if (targetId === user.id) redirect("/admin/users?status=cannot-delete-self");

  const { error } = await service.auth.admin.deleteUser(targetId);
  if (error) redirect("/admin/users?status=delete-error");
  await writeAdminLog(service, user.id, "user_deleted", targetId);
  revalidatePath("/admin/users");
  redirect("/admin/users?status=deleted");
}

export async function adminSendPasswordResetAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/admin/users?status=invalid");
  const { error } = await service.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.WORKSPACE_APP_URL ?? "http://localhost:3000"}/reset-password`,
  });
  if (error) redirect("/admin/users?status=reset-error");
  await writeAdminLog(service, user.id, "password_reset_requested", null, { email_domain: email.split("@")[1] });
  redirect("/admin/users?status=reset-sent");
}

export async function adminCreateSystemNotificationAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const targetUserId = String(formData.get("target_user_id") ?? "").trim() || null;
  if (!title || title.length > 120 || !content || content.length > 1000) redirect("/admin/notifications?status=invalid");
  if (targetUserId && !/^[0-9a-f-]{36}$/i.test(targetUserId)) redirect("/admin/notifications?status=invalid");

  const { error } = await service.from("system_notifications").insert({
    title,
    content,
    target_user_id: targetUserId,
    is_system: true,
    created_by: user.id,
  });
  if (error) redirect("/admin/notifications?status=create-error");
  await writeAdminLog(service, user.id, "system_notification_created", targetUserId, { title });
  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");
  redirect("/admin/notifications?status=created");
}

export async function adminUpsertSettingAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const key = String(formData.get("key") ?? "").trim();
  const value = String(formData.get("value") ?? "").trim();
  if (!/^[a-z][a-z0-9_.-]{1,63}$/.test(key) || value.length > 4000) redirect("/admin/settings?status=invalid");
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { redirect("/admin/settings?status=invalid-json"); }
  const { error } = await service.from("system_settings").upsert({ key, value: parsed, updated_by: user.id }, { onConflict: "key" });
  if (error) redirect("/admin/settings?status=save-error");
  await writeAdminLog(service, user.id, "system_setting_updated", null, { key });
  revalidatePath("/admin/settings");
  redirect("/admin/settings?status=saved");
}

export async function adminDeleteSettingAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const key = String(formData.get("key") ?? "").trim();
  if (!/^[a-z][a-z0-9_.-]{1,63}$/.test(key)) redirect("/admin/settings?status=invalid");
  const { error } = await service.from("system_settings").delete().eq("key", key);
  if (error) redirect("/admin/settings?status=delete-error");
  await writeAdminLog(service, user.id, "system_setting_deleted", null, { key });
  revalidatePath("/admin/settings");
  redirect("/admin/settings?status=deleted");
}

export async function adminRequestOwnPasswordResetAction() {
  const { user, service } = await requireAdmin();
  if (!user.email) redirect("/admin/profile?status=reset-error");
  const { error } = await service.auth.resetPasswordForEmail(user.email, {
    redirectTo: `${process.env.WORKSPACE_APP_URL ?? "http://localhost:3000"}/reset-password`,
  });
  if (error) redirect("/admin/profile?status=reset-error");
  await writeAdminLog(service, user.id, "admin_password_reset_requested", user.id, {});
  redirect("/admin/profile?status=reset-sent");
}

export async function adminSetWorkspaceArchivedAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const workspaceId = String(formData.get("workspace_id") ?? "");
  const operation = String(formData.get("operation") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId) || !["archive", "restore"].includes(operation)) redirect("/admin/workspaces?status=invalid");

  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) redirect("/admin/login");
  const { error } = await supabase.rpc(operation === "archive" ? "admin_archive_workspace" : "admin_restore_workspace", {
    p_workspace_id: workspaceId,
  });
  if (error) redirect(`/admin/workspaces?status=${operation}-error`);

  await writeAdminLog(service, user.id, operation === "archive" ? "workspace_archived_by_admin" : "workspace_restored_by_admin", null, { workspace_id: workspaceId });
  revalidatePath("/admin/workspaces");
  revalidatePath("/admin");
  redirect(`/admin/workspaces?status=${operation === "archive" ? "workspace-archived" : "workspace-restored"}`);
}
