# RBAC Matrix

Platform Admin và Workspace role là hai hệ quyền độc lập. `User` là người dùng đã xác thực ở cấp nền tảng, không phải Workspace role.

| Hành động | Guest | User | Owner | Member | Viewer | Platform Admin |
|---|---:|---:|---:|---:|---:|---:|
| Xem public pages | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Truy cập tài khoản cá nhân | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Gửi yêu cầu xóa tài khoản của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem trạng thái request của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem Workspace theo membership | — | Theo membership | ✓ | ✓ | ✓ | Không mặc định |
| Sửa name/description/slug Workspace | — | — | ✓ | — | — | Không mặc định |
| Mời/revoke/resend thành viên | — | — | ✓ | — | — | Không mặc định |
| Gỡ thành viên khỏi Workspace hiện tại | — | — | ✓ | — | — | Không mặc định |
| Gỡ thành viên khỏi Workspace khác | — | — | — | — | — | — |
| Xem danh sách thành viên | — | Theo membership | ✓ | ✓ | ✓ | Không mặc định |
| Thay đổi role Member/Viewer | — | — | ✓ | — | — | Không mặc định |
| Chuyển Owner | — | — | ✓ | — | — | — |
| Archive/restore Workspace | — | — | ✓ | — | — | Không mặc định |
| Đọc notification của mình | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| Review/approve/reject/fulfil account deletion request | — | — | — | — | — | ✓ |
| Quản trị user/workspace ở cấp nền tảng | — | — | — | — | — | ✓ |
| Quản trị Platform Admin | — | — | — | — | — | ✓, bảo vệ admin cuối |
| Xem audit/security logs | — | — | — | — | — | ✓ |

### Phạm vi quản lý thành viên theo Workspace

- Owner được mời thành viên, đổi role Member/Viewer và gỡ membership trong Workspace mà chính Owner đang sở hữu. Quyền được kiểm tra lại ở database theo đúng `workspace_id` của membership đích.
- Workspace chỉ có ba role: Owner, Member và Viewer. Không có role Workspace Admin; Platform Admin là vai trò cấp nền tảng riêng.
- Gỡ thành viên chỉ xóa hàng membership `(workspace_id, user_id)` của Workspace hiện tại. Không xóa `auth.users`, `profiles` hoặc membership của người đó ở Workspace khác.
- Không thể gỡ Owner hiện tại hoặc làm Workspace mất Owner duy nhất. Phải chuyển quyền Owner hợp lệ trước khi xử lý membership của Owner.
- Owner của Workspace A không có quyền xem hoặc thay đổi membership của Workspace B chỉ vì biết `workspace_id` hoặc `user_id` của B.

## Quy tắc bắt buộc

- Mỗi Workspace chỉ có một Owner. Chỉ Owner hiện tại được chuyển quyền Owner; việc chuyển là atomic.
- Workspace chỉ có Owner, Member và Viewer; không có Workspace Admin.
- Member/Viewer không có quyền ghi nếu không được policy cấp rõ.
- Không thể xóa/hạ quyền Owner cuối cùng hoặc Platform Admin cuối cùng.
- Mọi thao tác quản trị Workspace đều do Owner; Member/Viewer chỉ có quyền đọc/hoạt động theo module.
- Platform Admin không tự động có quyền đọc private content của Workspace.
- User chỉ gửi và xem request xóa tài khoản của chính mình. User không tự approve/fulfil, không sửa reviewer/status nội bộ.
- Chỉ Platform Admin được phép review/approve/reject/fulfil account deletion request theo trusted server path và có audit.
- Không dùng `user_metadata` hoặc role client gửi làm nguồn phân quyền.
- Mọi mutation được kiểm tra ở server và RLS; ẩn/hiện UI không phải security boundary.
