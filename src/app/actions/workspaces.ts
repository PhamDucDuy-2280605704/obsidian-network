"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";
import { invitationDeliveryErrorCode, sendWorkspaceInvitationEmail } from "@/lib/workspaces/mailer";
import { isValidWorkspaceSlug, workspaceSlugFromName } from "@/lib/workspaces/slug";

async function requireCurrentUser(nextPath = "/workspaces") {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login?status=setup");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  const { data: isAdmin, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError) redirect("/login?status=auth-unavailable");
  if (isAdmin === true) redirect("/admin/login?status=user-portal-denied");
  return { supabase, user };
}

function textField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function requireExpectedUser(formData: FormData, userId: string, path: string) {
  if (textField(formData, "expected_user_id") !== userId) {
    redirect(`${path}?status=session-changed`);
  }
}

function requireWorkspaceId(formData: FormData, path = "/workspaces"): string {
  const id = textField(formData, "workspace_id");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    redirect(`${path}?status=invalid-workspace`);
  }
  return id;
}

function refreshWorkspacePaths(workspaceId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/workspaces");
  if (workspaceId) revalidatePath(`/workspaces/${workspaceId}`);
}

export async function createWorkspaceAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  requireExpectedUser(formData, user.id, "/workspaces");
  if (!user.email_confirmed_at) redirect("/workspaces?status=email-unverified");

  const name = textField(formData, "name");
  const description = textField(formData, "description") || null;
  const providedSlug = textField(formData, "slug");
  const slug = workspaceSlugFromName(providedSlug || name);
  if (!name || Array.from(name).length > 100 || (description && Array.from(description).length > 500) || !isValidWorkspaceSlug(slug)) {
    redirect("/workspaces?status=invalid-workspace");
  }

  const { data, error } = await supabase.rpc("create_workspace", {
    p_name: name,
    p_slug: slug,
    p_description: description,
  });
  if (error || typeof data !== "string") {
    const status = error?.code === "23505" ? "slug-taken" : "create-error";
    redirect(`/workspaces?status=${status}`);
  }

  refreshWorkspacePaths(data);
  redirect(`/workspaces/${data}?status=created`);
}

export async function updateWorkspaceDetailsAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData, "/workspaces");
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  const name = textField(formData, "name");
  const description = textField(formData, "description") || null;
  if (!name || Array.from(name).length > 100 || (description && Array.from(description).length > 500)) redirect(`${path}?status=invalid-details`);
  const { error } = await supabase.rpc("update_workspace_details", {
    p_workspace_id: workspaceId,
    p_name: name,
    p_description: description,
  });
  if (error) redirect(`${path}?status=update-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=updated`);
}

export async function changeWorkspaceSlugAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData, "/workspaces");
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  const slug = textField(formData, "slug").toLowerCase();
  if (!isValidWorkspaceSlug(slug)) redirect(`${path}?status=invalid-slug`);
  const { error } = await supabase.rpc("change_workspace_slug", { p_workspace_id: workspaceId, p_slug: slug });
  if (error) redirect(`${path}?status=${error.code === "23505" ? "slug-taken" : "slug-error"}`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=slug-updated`);
}

export async function changeWorkspaceMemberRoleAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  const targetUserId = textField(formData, "target_user_id");
  const role = textField(formData, "role");
  if (!targetUserId || !["member", "viewer"].includes(role)) redirect(`${path}?status=invalid-role`);
  const { error } = await supabase.rpc("change_workspace_member_role", {
    p_workspace_id: workspaceId,
    p_target_user_id: targetUserId,
    p_new_role: role,
  });
  if (error) redirect(`${path}?status=role-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=role-updated`);
}

export async function removeWorkspaceMemberAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  const targetUserId = textField(formData, "target_user_id");
  if (!targetUserId || targetUserId === user.id) redirect(`${path}?status=invalid-member`);
  const { error } = await supabase.rpc("remove_workspace_member", {
    p_workspace_id: workspaceId,
    p_target_user_id: targetUserId,
  });
  if (error) redirect(`${path}?status=remove-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=member-removed`);
}

export async function transferWorkspaceOwnerAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  if (formData.get("confirm_transfer") !== "yes") redirect(`${path}?status=confirmation-required`);
  const targetUserId = textField(formData, "target_user_id");
  if (!targetUserId || targetUserId === user.id) redirect(`${path}?status=invalid-owner`);
  const { error } = await supabase.rpc("transfer_workspace_owner", {
    p_workspace_id: workspaceId,
    p_new_owner_user_id: targetUserId,
  });
  if (error) redirect(`${path}?status=transfer-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=owner-transferred`);
}

export async function archiveWorkspaceAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  if (formData.get("confirm_archive") !== "yes") redirect(`${path}?status=confirmation-required`);
  const { error } = await supabase.rpc("archive_workspace", { p_workspace_id: workspaceId });
  if (error) redirect(`${path}?status=archive-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=archived`);
}

export async function restoreWorkspaceAction(formData: FormData) {
  const { supabase, user } = await requireCurrentUser();
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  requireExpectedUser(formData, user.id, path);
  const { error } = await supabase.rpc("restore_workspace", { p_workspace_id: workspaceId });
  if (error) redirect(`${path}?status=restore-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=restored`);
}

function workspaceAppUrl(): URL | null {
  const configured = process.env.WORKSPACE_APP_URL?.trim();
  if (!configured && process.env.NODE_ENV !== "production") return new URL("http://localhost:3000");
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (url.username || url.password || url.search || url.hash) return null;
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") return null;
    if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname))) return null;
    return url;
  } catch {
    return null;
  }
}

async function deliverInvitation(input: {
  invitationId: string;
  email: string;
  workspaceName: string;
  inviterEmail: string;
  rawToken: string;
  redirectPath: string;
}) {
  const service = createSupabaseServiceRoleClient();
  const appUrl = workspaceAppUrl();
  if (!service || !appUrl) redirect(`${input.redirectPath}?status=invitation-config-required`);

  const acceptUrl = new URL("/workspace-invitations/accept", appUrl);
  acceptUrl.searchParams.set("token", input.rawToken);

  let deliveryFailure: unknown = null;
  try {
    await sendWorkspaceInvitationEmail({
      to: input.email,
      workspaceName: input.workspaceName,
      inviterEmail: input.inviterEmail,
      acceptUrl: acceptUrl.toString(),
      invitationId: input.invitationId,
    });
  } catch (error) {
    deliveryFailure = error;
  }

  if (deliveryFailure) {
    const { error: recordError } = await service.rpc("record_workspace_invitation_delivery", {
      p_invitation_id: input.invitationId,
      p_delivery_status: "failed",
      p_error_code: invitationDeliveryErrorCode(deliveryFailure),
    });
    if (recordError) redirect(`${input.redirectPath}?status=invitation-queued`);
    revalidatePath(input.redirectPath);
    redirect(`${input.redirectPath}?status=invitation-failed`);
  }

  const { error: recordError } = await service.rpc("record_workspace_invitation_delivery", {
    p_invitation_id: input.invitationId,
    p_delivery_status: "sent",
    p_error_code: null,
  });
  if (recordError) redirect(`${input.redirectPath}?status=invitation-queued`);
  revalidatePath(input.redirectPath);
  redirect(`${input.redirectPath}?status=invitation-sent`);
}

async function currentWorkspaceName(supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>, workspaceId: string) {
  const { data, error } = await supabase.from("workspaces").select("name").eq("id", workspaceId).maybeSingle();
  if (error || !data?.name) return null;
  return data.name as string;
}

export async function createWorkspaceInvitationAction(formData: FormData) {
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  const { supabase, user } = await requireCurrentUser(path);
  requireExpectedUser(formData, user.id, path);
  if (!user.email_confirmed_at || !user.email) redirect(`${path}?status=email-unverified`);

  const email = textField(formData, "email").toLowerCase();
  const role = textField(formData, "role");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !["member", "viewer"].includes(role)) redirect(`${path}?status=invalid-invitation`);
  const workspaceName = await currentWorkspaceName(supabase, workspaceId);
  if (!workspaceName) redirect(`${path}?status=workspace-read-error`);
  if (!createSupabaseServiceRoleClient() || !workspaceAppUrl()) redirect(`${path}?status=invitation-config-required`);

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken, "utf8").digest("hex");
  const { data, error } = await supabase.rpc("create_workspace_invitation", {
    p_workspace_id: workspaceId,
    p_email: email,
    p_role: role,
    p_token_hash: tokenHash,
  });
  if (error || typeof data !== "string") redirect(`${path}?status=invitation-create-error`);

  await deliverInvitation({
    invitationId: data, email, workspaceName,
    inviterEmail: user.email, rawToken, redirectPath: path,
  });
}

export async function resendWorkspaceInvitationAction(formData: FormData) {
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  const { supabase, user } = await requireCurrentUser(path);
  requireExpectedUser(formData, user.id, path);
  if (!user.email_confirmed_at || !user.email) redirect(`${path}?status=email-unverified`);
  const invitationId = textField(formData, "invitation_id");
  if (!invitationId) redirect(`${path}?status=invalid-invitation`);
  const workspaceName = await currentWorkspaceName(supabase, workspaceId);
  if (!workspaceName) redirect(`${path}?status=workspace-read-error`);
  if (!createSupabaseServiceRoleClient() || !workspaceAppUrl()) redirect(`${path}?status=invitation-config-required`);

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken, "utf8").digest("hex");
  const { data, error } = await supabase.rpc("resend_workspace_invitation", {
    p_workspace_id: workspaceId,
    p_invitation_id: invitationId,
    p_new_token_hash: tokenHash,
  });
  const invitation = Array.isArray(data) ? data[0] as { invitation_id?: string; email_normalized?: string; role?: string } | undefined : undefined;
  if (error || !invitation?.invitation_id || !invitation.email_normalized || !invitation.role) redirect(`${path}?status=invitation-resend-error`);
  await deliverInvitation({
    invitationId: invitation.invitation_id, email: invitation.email_normalized,
    workspaceName, inviterEmail: user.email, rawToken, redirectPath: path,
  });
}

export async function revokeWorkspaceInvitationAction(formData: FormData) {
  const workspaceId = requireWorkspaceId(formData);
  const path = `/workspaces/${workspaceId}`;
  const { supabase, user } = await requireCurrentUser(path);
  requireExpectedUser(formData, user.id, path);
  const invitationId = textField(formData, "invitation_id");
  if (!invitationId) redirect(`${path}?status=invalid-invitation`);
  const { error } = await supabase.rpc("revoke_workspace_invitation", {
    p_workspace_id: workspaceId,
    p_invitation_id: invitationId,
  });
  if (error) redirect(`${path}?status=invitation-revoke-error`);
  refreshWorkspacePaths(workspaceId);
  redirect(`${path}?status=invitation-revoked`);
}

export async function acceptWorkspaceInvitationAction(formData: FormData) {
  const rawToken = textField(formData, "token");
  if (rawToken.length < 32 || rawToken.length > 128 || !/^[A-Za-z0-9_-]+$/.test(rawToken)) {
    redirect("/workspace-invitations/accept?status=invalid");
  }
  const tokenHash = createHash("sha256").update(rawToken, "utf8").digest("hex");
  const nextPath = `/workspace-invitations/accept?token=${encodeURIComponent(rawToken)}`;
  const { supabase, user } = await requireCurrentUser(nextPath);
  requireExpectedUser(formData, user.id, "/workspace-invitations/accept");
  if (!user.email_confirmed_at || !user.email) redirect(`${nextPath}&status=email-unverified`);
  const { data, error } = await supabase.rpc("accept_workspace_invitation", { p_token_hash: tokenHash });
  if (error || typeof data !== "string") redirect("/workspace-invitations/accept?status=invalid");
  revalidatePath("/dashboard");
  revalidatePath("/workspaces");
  redirect(`/workspaces/${data}?status=invitation-accepted`);
}
