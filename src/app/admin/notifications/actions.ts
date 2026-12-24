"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AUTH_PAGE_SIZE = 200;
const RESULT_PAGE_SIZE = 25;
const MAX_AUTH_PAGES = 1000;

type Recipient = { id: string; email: string };

async function requireAdminService() {
  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) redirect("/admin/login?status=setup");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/admin/login");
  const { data: allowed, error: roleError } = await supabase.rpc("current_user_is_platform_admin");
  if (roleError || allowed !== true) redirect("/admin/login?status=denied");
  const service = createSupabaseServiceRoleClient();
  if (!service) redirect("/admin/notifications?status=create-error");
  return { user, service };
}

/** Search email across the complete Auth Users list, returning a small page. */
export async function adminSearchNotificationRecipients(queryInput: string, pageInput: number) {
  const { service } = await requireAdminService();
  const query = String(queryInput ?? "").trim().slice(0, 120).toLocaleLowerCase("vi");
  const parsedPage = Number.isFinite(pageInput) ? Math.floor(pageInput) : 1;
  const page = Math.max(1, Math.min(parsedPage, 10000));
  if (query.length < 2) return { users: [] as Recipient[], hasNextPage: false, error: false, scanLimitReached: false };

  const start = (page - 1) * RESULT_PAGE_SIZE;
  const stopAfter = start + RESULT_PAGE_SIZE + 1;
  const matches: Recipient[] = [];
  let reachedEnd = false;
  let scanLimitReached = false;

  for (let authPage = 1; authPage <= MAX_AUTH_PAGES; authPage += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page: authPage, perPage: AUTH_PAGE_SIZE });
    if (error) return { users: [] as Recipient[], hasNextPage: false, error: true, scanLimitReached: false };
    const users = data?.users ?? [];
    if (users.length === 0) {
      reachedEnd = true;
      break;
    }

    for (const item of users) {
      const email = item.email ?? "";
      if (!email.toLocaleLowerCase("vi").includes(query)) continue;
      matches.push({ id: item.id, email });
      if (matches.length >= stopAfter) break;
    }

    if (matches.length >= stopAfter) break;
    if (users.length < AUTH_PAGE_SIZE) {
      reachedEnd = true;
      break;
    }
  }

  if (!reachedEnd && matches.length < stopAfter) scanLimitReached = true;
  return {
    users: matches.slice(start, start + RESULT_PAGE_SIZE),
    hasNextPage: matches.length > start + RESULT_PAGE_SIZE,
    error: false,
    scanLimitReached,
  };
}

/** Create a notification only after the Admin explicitly chooses its audience. */
export async function adminCreateSystemNotificationV3Action(formData: FormData) {
  const { user, service } = await requireAdminService();
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const recipientMode = String(formData.get("recipient_mode") ?? "");
  const submittedTargetUserId = String(formData.get("target_user_id") ?? "").trim();

  if (!title || title.length > 120 || !content || content.length > 1000) redirect("/admin/notifications?status=invalid");
  if (recipientMode !== "all" && recipientMode !== "specific") redirect("/admin/notifications?status=invalid");

  let targetUserId: string | null = null;
  if (recipientMode === "specific") {
    if (!UUID_PATTERN.test(submittedTargetUserId)) redirect("/admin/notifications?status=invalid");
    const { data, error } = await service.auth.admin.getUserById(submittedTargetUserId);
    if (error || !data.user) redirect("/admin/notifications?status=invalid");
    targetUserId = submittedTargetUserId;
  }

  // The database RPC writes the notification and audit row atomically.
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
