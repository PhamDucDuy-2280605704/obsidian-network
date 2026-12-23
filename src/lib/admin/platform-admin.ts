import { notFound, redirect } from "next/navigation";
import { createSupabaseAdminServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const ADMIN_PAGE_SIZE = 25;

const WORKSPACE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isWorkspaceId(value: string): boolean {
  return WORKSPACE_ID_PATTERN.test(value);
}

// Kiểm tra Platform Admin ở phía máy chủ cho mọi trang /admin.
// - Chưa đăng nhập: chuyển tới đăng nhập, quay lại đúng trang sau đó.
// - Đã đăng nhập nhưng không phải Platform Admin (hoặc dịch vụ lỗi): 404, không tiết lộ khu quản trị có tồn tại.
// Quyền thật được ép ở database: mọi hàm admin_* tự kiểm tra lại, nên đây chỉ là lớp giao diện.
export async function requirePlatformAdmin(nextPath: string) {
  if (!isSupabaseConfigured()) notFound();

  const supabase = await createSupabaseAdminServerClient();
  if (!supabase) notFound();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) redirect(`/admin/login?next=${encodeURIComponent(nextPath)}`);

  const { data: isAdmin, error } = await supabase.rpc("current_user_is_platform_admin");
  if (error || isAdmin !== true) notFound();

  return { supabase, user };
}

export function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(page) && page >= 1 && page <= 10000 ? page : 1;
}

export function pageOffset(page: number): number {
  return (page - 1) * ADMIN_PAGE_SIZE;
}

// Múi giờ cố định để thời gian hiển thị giống nhau mọi nơi.
const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  workspace_created: "Tạo Workspace",
  workspace_updated: "Cập nhật thông tin Workspace",
  workspace_slug_changed: "Đổi slug Workspace",
  member_invited: "Mời thành viên",
  invitation_revoked: "Thu hồi lời mời",
  invitation_accepted: "Chấp nhận lời mời",
  member_removed: "Gỡ thành viên",
  member_role_changed: "Đổi vai trò thành viên",
  owner_transferred: "Chuyển quyền Owner",
  workspace_archived: "Lưu trữ Workspace",
  workspace_restored: "Khôi phục Workspace",
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

const ROLE_LABELS: Record<string, string> = { owner: "Owner", member: "Member", viewer: "Viewer" };
const roleLabel = (role: unknown) => (typeof role === "string" ? ROLE_LABELS[role] ?? role : "?");

// Tóm tắt metadata của nhật ký kiểm toán. Cơ sở dữ liệu chỉ cho phép một số khóa an toàn (vai trò, slug, tên trường).
export function auditMetadataSummary(action: string, metadata: unknown): string {
  const data = (metadata && typeof metadata === "object" ? metadata : {}) as Record<string, unknown>;

  switch (action) {
    case "workspace_created":
      return typeof data.slug === "string" ? `Slug: ${data.slug}` : "";
    case "workspace_updated":
      return Array.isArray(data.changed_fields) ? `Trường đổi: ${data.changed_fields.join(", ")}` : "";
    case "workspace_slug_changed":
      return `${String(data.old_slug ?? "?")} → ${String(data.new_slug ?? "?")}`;
    case "member_invited":
    case "invitation_revoked":
    case "invitation_accepted":
      return `Vai trò: ${roleLabel(data.role)}`;
    case "member_removed":
      return `Vai trò đã gỡ: ${roleLabel(data.removed_role)}`;
    case "member_role_changed":
      return `${roleLabel(data.old_role)} → ${roleLabel(data.new_role)}`;
    case "owner_transferred":
      return `Owner cũ trở thành ${roleLabel(data.former_owner_role)}`;
    default:
      return "";
  }
}
