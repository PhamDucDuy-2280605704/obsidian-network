"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { buildPublicApplicationUrl } from "@/lib/app-url";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ServiceClient = NonNullable<ReturnType<typeof createSupabaseServiceRoleClient>>;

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

/**
 * A failed audit insert is never treated as success. Callers must check the
 * returned boolean before starting a privileged action.
 */
async function writeAdminLog(
  service: ServiceClient,
  actorId: string,
  action: string,
  targetId: string | null,
  detail: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    const { error } = await service.from("platform_admin_action_logs").insert({
      actor_admin_id: actorId,
      action,
      target_user_id: targetId,
      detail,
    });
    if (error) {
      console.error("[admin/audit] insert failed", { action, code: error.code ?? "unknown" });
      return false;
    }
    return true;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : "unknown";
    console.error("[admin/audit] insert threw", { action, code });
    return false;
  }
}

async function writeAdminLogBestEffort(
  service: ServiceClient,
  actorId: string,
  action: string,
  detail: Record<string, unknown> = {},
) {
  // The corresponding *_requested event has already been committed. This
  // follow-up event improves diagnosis but must not hide the original failure.
  await writeAdminLog(service, actorId, action, null, detail);
}

function safeErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return error.code.slice(0, 80);
  }
  return "unknown";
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
  if (!UUID_PATTERN.test(targetId) || !["active", "locked"].includes(status)) redirect("/admin/users?status=invalid");
  if (targetId === user.id && status === "locked") redirect("/admin/users?status=cannot-lock-self");
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  const expectedConfirmation = status === "locked" ? "KHOA" : "MO_KHOA";
  if (confirmation !== expectedConfirmation) redirect("/admin/users?status=status-confirm-required");

  const operation = status === "locked" ? "user_lock" : "user_unlock";
  const auditDetail = { target_user_id: targetId };
  if (!(await writeAdminLog(service, user.id, `${operation}_requested`, targetId, auditDetail))) {
    redirect("/admin/users?status=audit-error");
  }

  const { error } = await service.auth.admin.updateUserById(targetId, {
    ban_duration: status === "locked" ? "876000h" : "none",
  });
  if (error) {
    await writeAdminLogBestEffort(service, user.id, `${operation}_failed`, { ...auditDetail, error_code: safeErrorCode(error) });
    redirect("/admin/users?status=update-error");
  }

  const completedAction = status === "locked" ? "user_locked" : "user_unlocked";
  if (!(await writeAdminLog(service, user.id, completedAction, targetId, auditDetail))) {
    redirect("/admin/users?status=audit-warning");
  }
  revalidatePath("/admin/users");
  redirect(`/admin/users?status=${status === "locked" ? "locked" : "unlocked"}`);
}

export async function adminSetUserAdminAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "");
  const makeAdminInput = String(formData.get("make_admin") ?? "");
  const makeAdmin = makeAdminInput === "yes";
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (!UUID_PATTERN.test(targetId) || !["yes", "no"].includes(makeAdminInput)) redirect("/admin/users?status=invalid");
  if (targetId === user.id && !makeAdmin) redirect("/admin/users?status=cannot-demote-self");
  const expectedConfirmation = makeAdmin ? "CAP_ADMIN" : "THU_HOI_ADMIN";
  if (confirmation !== expectedConfirmation) redirect("/admin/users?status=role-confirm-required");

  const operation = makeAdmin ? "platform_admin_grant" : "platform_admin_revoke";
  const auditDetail = { target_user_id: targetId };
  if (!(await writeAdminLog(service, user.id, `${operation}_requested`, targetId, auditDetail))) {
    redirect("/admin/users?status=audit-error");
  }

  if (makeAdmin) {
    const { error } = await service.from("platform_admins").upsert(
      { user_id: targetId, granted_by: user.id },
      { onConflict: "user_id" },
    );
    if (error) {
      await writeAdminLogBestEffort(service, user.id, `${operation}_failed`, { ...auditDetail, error_code: safeErrorCode(error) });
      redirect("/admin/users?status=role-error");
    }
  } else {
    const { error } = await service.from("platform_admins").delete().eq("user_id", targetId);
    if (error) {
      await writeAdminLogBestEffort(service, user.id, `${operation}_failed`, { ...auditDetail, error_code: safeErrorCode(error) });
      redirect("/admin/users?status=role-error");
    }
  }

  const completedAction = makeAdmin ? "platform_admin_granted" : "platform_admin_revoked";
  if (!(await writeAdminLog(service, user.id, completedAction, targetId, auditDetail))) {
    redirect("/admin/users?status=audit-warning");
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  redirect("/admin/users?status=role-updated");
}

export async function adminDeleteUserAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (!UUID_PATTERN.test(targetId)) redirect("/admin/users?status=invalid");
  if (targetId === user.id) redirect("/admin/users?status=cannot-delete-self");
  if (confirmation !== "XOA") redirect("/admin/users?status=confirm-required");

  const [{ data: targetAdmin, error: roleLookupError }, { data: targetData, error: userLookupError }] = await Promise.all([
    service.from("platform_admins").select("user_id").eq("user_id", targetId).maybeSingle(),
    service.auth.admin.getUserById(targetId),
  ]);
  if (roleLookupError) redirect("/admin/users?status=role-check-error");
  if (targetAdmin) redirect("/admin/users?status=delete-admin");
  if (userLookupError || !targetData.user) redirect("/admin/users?status=user-not-found");

  const emailDomain = targetData.user.email?.split("@")[1] ?? null;
  const auditDetail = { target_user_id: targetId, target_email_domain: emailDomain };

  // A deletion uses the Auth Admin API, outside a PostgreSQL transaction. Save
  // the intent first. The FK is ON DELETE SET NULL, while detail keeps the UUID.
  if (!(await writeAdminLog(service, user.id, "user_delete_requested", targetId, auditDetail))) {
    redirect("/admin/users?status=audit-error");
  }

  const { error } = await service.auth.admin.deleteUser(targetId);
  if (error) {
    await writeAdminLogBestEffort(service, user.id, "user_delete_failed", {
      ...auditDetail,
      error_code: safeErrorCode(error),
    });
    redirect("/admin/users?status=delete-error");
  }

  // Never put the deleted UUID into target_user_id: that column references
  // auth.users and would be nulled by FK cleanup. Keep it in JSON detail.
  if (!(await writeAdminLog(service, user.id, "user_deleted", null, auditDetail))) {
    redirect("/admin/users?status=audit-warning");
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  redirect("/admin/users?status=deleted");
}

export async function adminSendPasswordResetAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const targetId = String(formData.get("target_user_id") ?? "").trim();
  if (!UUID_PATTERN.test(targetId)) redirect("/admin/users?status=invalid");

  // Never trust a hidden email field. Resolve the recipient from Supabase Auth on the server.
  const { data: targetData, error: userLookupError } = await service.auth.admin.getUserById(targetId);
  const email = targetData?.user?.email?.trim().toLowerCase() ?? "";
  if (userLookupError || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/admin/users?status=reset-error");
  }

  const auditDetail = { target_user_id: targetId, email_domain: email.split("@")[1] ?? null };
  const resetRedirectUrl = buildPublicApplicationUrl("/reset-password");
  if (!resetRedirectUrl) redirect("/admin/users?status=reset-url-config");
  if (!(await writeAdminLog(service, user.id, "password_reset_requested", targetId, auditDetail))) {
    redirect("/admin/users?status=audit-error");
  }

  const { error } = await service.auth.resetPasswordForEmail(email, {
    redirectTo: resetRedirectUrl,
  });
  if (error) {
    await writeAdminLogBestEffort(service, user.id, "password_reset_failed", { ...auditDetail, error_code: safeErrorCode(error) });
    redirect("/admin/users?status=reset-error");
  }
  if (!(await writeAdminLog(service, user.id, "password_reset_sent", targetId, auditDetail))) {
    redirect("/admin/users?status=audit-warning");
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?status=reset-sent");
}

export async function adminCreateSystemNotificationAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const targetUserId = String(formData.get("target_user_id") ?? "").trim() || null;
  if (!title || title.length > 120 || !content || content.length > 1000) redirect("/admin/notifications?status=invalid");
  if (targetUserId && !UUID_PATTERN.test(targetUserId)) redirect("/admin/notifications?status=invalid");

  // Notification and audit entry are written by one database function/transaction.
  const { data: notificationId, error } = await service.rpc("admin_create_system_notification", {
    p_actor_admin_id: user.id,
    p_title: title,
    p_content: content,
    p_target_user_id: targetUserId,
  });
  if (error || typeof notificationId !== "string") redirect("/admin/notifications?status=create-error");

  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");
  revalidatePath("/overview");
  redirect("/admin/notifications?status=created");
}

export async function adminDeleteSystemNotificationAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const notificationId = String(formData.get("notification_id") ?? "").trim();
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (!UUID_PATTERN.test(notificationId)) redirect("/admin/notifications?status=invalid");
  if (confirmation !== "XOA") redirect("/admin/notifications?status=confirm-required");

  // Delete and audit are atomic: if the audit insert fails, PostgreSQL rolls back the delete.
  const { data: deleted, error } = await service.rpc("admin_delete_system_notification", {
    p_notification_id: notificationId,
    p_actor_admin_id: user.id,
  });
  if (error) redirect("/admin/notifications?status=delete-error");
  if (deleted !== true) redirect("/admin/notifications?status=not-found");

  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");
  revalidatePath("/overview");
  redirect("/admin/notifications?status=deleted");
}

export async function adminUpsertSettingAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const key = String(formData.get("key") ?? "").trim();
  const value = String(formData.get("value") ?? "").trim();
  if (!/^[a-z][a-z0-9_.-]{1,63}$/.test(key) || value.length > 4000) redirect("/admin/settings?status=invalid");
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { redirect("/admin/settings?status=invalid-json"); }
  const auditDetail = { key };
  if (!(await writeAdminLog(service, user.id, "system_setting_update_requested", null, auditDetail))) {
    redirect("/admin/settings?status=audit-error");
  }

  const { error } = await service.from("system_settings").upsert(
    { key, value: parsed, updated_by: user.id },
    { onConflict: "key" },
  );
  if (error) {
    await writeAdminLogBestEffort(service, user.id, "system_setting_update_failed", { ...auditDetail, error_code: safeErrorCode(error) });
    redirect("/admin/settings?status=save-error");
  }
  if (!(await writeAdminLog(service, user.id, "system_setting_updated", null, auditDetail))) {
    redirect("/admin/settings?status=audit-warning");
  }
  revalidatePath("/admin/settings");
  redirect("/admin/settings?status=saved");
}

export async function adminDeleteSettingAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const key = String(formData.get("key") ?? "").trim();
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (!/^[a-z][a-z0-9_.-]{1,63}$/.test(key)) redirect("/admin/settings?status=invalid");
  if (confirmation !== "XOA") redirect("/admin/settings?status=confirm-required");
  const auditDetail = { key };
  if (!(await writeAdminLog(service, user.id, "system_setting_delete_requested", null, auditDetail))) {
    redirect("/admin/settings?status=audit-error");
  }

  const { data: deletedRows, error } = await service.from("system_settings").delete().eq("key", key).select("key");
  if (error) {
    await writeAdminLogBestEffort(service, user.id, "system_setting_delete_failed", { ...auditDetail, error_code: safeErrorCode(error) });
    redirect("/admin/settings?status=delete-error");
  }
  if (!deletedRows?.length) redirect("/admin/settings?status=not-found");
  if (!(await writeAdminLog(service, user.id, "system_setting_deleted", null, auditDetail))) {
    redirect("/admin/settings?status=audit-warning");
  }
  revalidatePath("/admin/settings");
  redirect("/admin/settings?status=deleted");
}

export async function adminRequestOwnPasswordResetAction() {
  const { user, service } = await requireAdmin();
  if (!user.email) redirect("/admin/profile?status=reset-error");
  const resetRedirectUrl = buildPublicApplicationUrl("/reset-password");
  if (!resetRedirectUrl) redirect("/admin/profile?status=reset-url-config");
  if (!(await writeAdminLog(service, user.id, "admin_password_reset_requested", user.id, {}))) {
    redirect("/admin/profile?status=audit-error");
  }

  const { error } = await service.auth.resetPasswordForEmail(user.email, {
    redirectTo: resetRedirectUrl,
  });
  if (error) {
    await writeAdminLogBestEffort(service, user.id, "admin_password_reset_failed", { error_code: safeErrorCode(error) });
    redirect("/admin/profile?status=reset-error");
  }
  if (!(await writeAdminLog(service, user.id, "admin_password_reset_sent", user.id, {}))) {
    redirect("/admin/profile?status=audit-warning");
  }
  redirect("/admin/profile?status=reset-sent");
}

export async function adminSetWorkspaceArchivedAction(formData: FormData) {
  const { user, service } = await requireAdmin();
  const workspaceId = String(formData.get("workspace_id") ?? "").trim();
  const operation = String(formData.get("operation") ?? "");
  if (!UUID_PATTERN.test(workspaceId) || !["archive", "restore"].includes(operation)) redirect("/admin/workspaces?status=invalid");

  const confirmation = String(formData.get("confirmation") ?? "");
  const expectedConfirmation = operation === "archive" ? "LUU_TRU" : "KHOI_PHUC";
  if (confirmation !== expectedConfirmation) {
    redirect(`/admin/workspaces?status=${operation}-confirm-required`);
  }

  const auditDetail = { workspace_id: workspaceId };
  const requestedAction = operation === "archive" ? "workspace_archive_requested" : "workspace_restore_requested";
  const completedAction = operation === "archive" ? "workspace_archived_by_admin" : "workspace_restored_by_admin";
  const failedAction = operation === "archive" ? "workspace_archive_failed" : "workspace_restore_failed";
  if (!(await writeAdminLog(service, user.id, requestedAction, null, auditDetail))) {
    redirect("/admin/workspaces?status=audit-error");
  }

  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) redirect("/admin/login");
  let operationError: { code?: string | null } | null = null;
  if (operation === "archive") {
    const { error } = await supabase.rpc("admin_archive_workspace", { p_workspace_id: workspaceId });
    operationError = error;
  } else {
    const { error } = await supabase.rpc("admin_restore_workspace", { p_workspace_id: workspaceId });
    operationError = error;
  }
  if (operationError) {
    await writeAdminLogBestEffort(service, user.id, failedAction, { ...auditDetail, error_code: safeErrorCode(operationError) });
    redirect(`/admin/workspaces?status=${operation}-error`);
  }

  if (!(await writeAdminLog(service, user.id, completedAction, null, auditDetail))) {
    redirect("/admin/workspaces?status=audit-warning");
  }
  revalidatePath("/admin/workspaces");
  revalidatePath(`/admin/workspaces/${workspaceId}`);
  revalidatePath("/admin");
  revalidatePath(`/workspace/${workspaceId}`);
  revalidatePath("/overview");
  redirect(`/admin/workspaces?status=${operation === "archive" ? "workspace-archived" : "workspace-restored"}`);
}
