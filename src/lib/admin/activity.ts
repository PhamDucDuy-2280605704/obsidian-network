const ACTION_LABELS: Readonly<Record<string, string>> = {
  user_lock_requested: "Yêu cầu khóa tài khoản",
  user_unlock_requested: "Yêu cầu mở khóa tài khoản",
  user_locked: "Đã khóa tài khoản",
  user_unlocked: "Đã mở khóa tài khoản",
  user_lock_failed: "Khóa tài khoản thất bại",
  user_unlock_failed: "Mở khóa tài khoản thất bại",
  platform_admin_grant_requested: "Yêu cầu cấp quyền Platform Admin",
  platform_admin_revoke_requested: "Yêu cầu thu hồi quyền Platform Admin",
  platform_admin_granted: "Đã cấp quyền Platform Admin",
  platform_admin_revoked: "Đã thu hồi quyền Platform Admin",
  platform_admin_grant_failed: "Cấp quyền Platform Admin thất bại",
  platform_admin_revoke_failed: "Thu hồi quyền Platform Admin thất bại",
  user_delete_requested: "Yêu cầu xóa tài khoản",
  user_deleted: "Đã xóa tài khoản",
  user_delete_failed: "Xóa tài khoản thất bại",
  password_reset_requested: "Yêu cầu đặt lại mật khẩu",
  password_reset_sent: "Đã gửi yêu cầu đặt lại mật khẩu",
  password_reset_failed: "Gửi yêu cầu đặt lại mật khẩu thất bại",
  system_notification_created: "Đã tạo thông báo hệ thống",
  system_notification_deleted: "Đã xóa thông báo hệ thống",
  system_setting_update_requested: "Yêu cầu cập nhật cấu hình",
  system_setting_updated: "Đã cập nhật cấu hình",
  system_setting_update_failed: "Cập nhật cấu hình thất bại",
  system_setting_delete_requested: "Yêu cầu xóa cấu hình",
  system_setting_deleted: "Đã xóa cấu hình",
  system_setting_delete_failed: "Xóa cấu hình thất bại",
  admin_password_reset_requested: "Yêu cầu đặt lại mật khẩu Admin",
  admin_password_reset_sent: "Đã gửi yêu cầu đặt lại mật khẩu Admin",
  admin_password_reset_failed: "Gửi yêu cầu đặt lại mật khẩu Admin thất bại",
  view_workspace: "Mở Workspace",
  workspace_archive_requested: "Yêu cầu lưu trữ Workspace",
  workspace_restore_requested: "Yêu cầu khôi phục Workspace",
  workspace_archived_by_admin: "Đã lưu trữ Workspace",
  workspace_restored_by_admin: "Đã khôi phục Workspace",
  workspace_archive_failed: "Lưu trữ Workspace thất bại",
  workspace_restore_failed: "Khôi phục Workspace thất bại",
};

const SAFE_SETTING_KEY = /^[a-z][a-z0-9_.-]{1,63}$/;
const SAFE_ERROR_CODE = /^[A-Za-z0-9_.-]{1,64}$/;

export function adminActivityLabel(action: string): string {
  return ACTION_LABELS[action] ?? "Hoạt động quản trị";
}

export function adminActivityActorLabel(actorId: string | null | undefined): string {
  return actorId ? "Platform Admin" : "Không xác định";
}

export function adminActivityTargetLabel(targetUserId: string | null | undefined): string {
  return targetUserId ? "Tài khoản liên quan" : "—";
}

export function adminActivitySummary(action: string, detail: unknown): string {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return "";
  const data = detail as Record<string, unknown>;

  if (action.startsWith("system_setting_") && typeof data.key === "string" && SAFE_SETTING_KEY.test(data.key)) {
    return "Khóa cấu hình: " + data.key;
  }

  if (typeof data.error_code === "string" && SAFE_ERROR_CODE.test(data.error_code)) {
    return "Mã lỗi: " + data.error_code;
  }

  return "";
}
