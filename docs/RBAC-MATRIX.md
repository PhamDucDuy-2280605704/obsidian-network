# RBAC Matrix

Platform Admin và Workspace role là hai hệ quyền độc lập. `User` là người dùng đã xác thực ở cấp nền tảng, không phải Workspace role.

| Hành động | Guest | User | Owner | Admin | Member | Viewer | Platform Admin |
|---|---:|---:|---:|---:|---:|---:|---:|
| Xem public pages | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Truy cập tài khoản cá nhân | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Gửi yêu cầu xóa tài khoản của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem trạng thái request của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem Workspace theo membership | — | Theo membership | ✓ | ✓ | ✓ | ✓ | Không mặc định |
| Sửa cấu hình Workspace | — | — | ✓ | ✓ | — | — | Không mặc định |
| Mời thành viên | — | — | ✓ | ✓ | — | — | Không mặc định |
| Gỡ thành viên khỏi Workspace hiện tại | — | — | ✓ | — | — | — | Không mặc định |
| Gỡ thành viên khỏi Workspace khác | — | — | — | — | — | — | — |
| Xem danh sách thành viên | — | Theo membership | ✓ | ✓ | ✓ | ✓ | Không mặc định |
| Thay đổi role Workspace | — | — | ✓ | Có giới hạn | — | — | Không mặc định |
| Chuyển Owner | — | — | ✓ | — | — | — | — |
| Archive/restore Workspace | — | — | ✓ | Theo policy được duyệt | — | — | Không mặc định |
| Đọc notification của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Review/approve/reject/fulfil account deletion request | — | — | — | — | — | — | ✓ |
| Quản trị user/workspace ở cấp nền tảng | — | — | — | — | — | — | ✓ |
| Quản trị Platform Admin | — | — | — | — | — | — | ✓, bảo vệ admin cuối |
| Xem audit/security logs | — | — | — | — | — | — | ✓ |

<!-- OBSIDIAN OWNER MEMBERSHIP SCOPE START -->
### Phạm vi quản lý thành viên theo Workspace

- Owner được mời thành viên và gỡ membership trong Workspace mà chính Owner đang sở hữu. Quyền được kiểm tra lại ở server và RLS theo đúng `workspace_id` của membership đích.
- Admin giữ quyền mời thành viên giới hạn như ma trận trên; không có quyền gỡ membership trong thiết kế hiện tại. Member và Viewer không được mời/gỡ thành viên.
- Gỡ thành viên nghĩa là xóa duy nhất liên kết `workspace_members` của cặp `(workspace_id, user_id)` trong Workspace hiện tại. Không xóa `auth.users`, `profiles` hoặc membership của người đó ở Workspace khác.
- Không thể gỡ Owner hiện tại hoặc làm Workspace mất Owner duy nhất. Cần chuyển quyền Owner hợp lệ trước khi xử lý membership của Owner.
- Owner của Workspace A không có quyền xem hoặc thay đổi membership của Workspace B chỉ vì biết `workspace_id` hoặc `user_id` của B.
<!-- OBSIDIAN OWNER MEMBERSHIP SCOPE END -->

## Quy tắc bắt buộc

- Mỗi Workspace chỉ có một Owner. Chỉ Owner hiện tại được chuyển quyền Owner; việc chuyển là atomic.
- Admin workspace không được tự phong Owner hoặc tự vượt giới hạn role.
- Member/Viewer không có quyền ghi nếu không được policy cấp rõ.
- Không thể xóa/hạ quyền Owner cuối cùng hoặc Platform Admin cuối cùng.
- Archive/restore do Owner; quyền Admin phụ thuộc policy riêng, không mặc định mở.
- Platform Admin không tự động có quyền đọc private content của Workspace.
- User chỉ gửi và xem request xóa tài khoản của chính mình. User không tự approve/fulfil, không sửa reviewer/status nội bộ.
- Chỉ Platform Admin được phép review/approve/reject/fulfil account deletion request theo trusted server path và có audit.
- Không dùng `user_metadata` hoặc role client gửi làm nguồn phân quyền.
- Mọi mutation được kiểm tra ở server và RLS; ẩn/hiện UI không phải security boundary.
