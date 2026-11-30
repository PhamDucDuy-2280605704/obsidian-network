# Module 5 — In-app Notifications

## Trạng thái

Source implementation đã được thêm vào working copy từ checkpoint người dùng gửi ngày 25/11/2026. Migration và pgTAP source đã được viết; chưa được apply hoặc chạy trên Supabase Local trong phiên này. Không xem đây là xác nhận Local/Hosted/Production.

## Phạm vi

- Notification inbox tại `/notifications`.
- Lọc: tất cả, chưa đọc, đã đọc, lời mời, hoạt động Workspace, bảo mật/quyền.
- Cursor pagination theo cặp `(created_at, notification_id)`; mặc định 20 mục, tối đa 50 ở RPC.
- Mark one read và mark all read.
- Unread count trên Dashboard.
- Tùy chỉnh notification tại `/notifications/preferences`.
- Notification tạo từ audit event tin cậy của Workspace; không nhận title/body/event do client gửi.
- Chỉ in-app; không bật email notification campaign, browser push, native push hoặc realtime subscription.

## Mô hình dữ liệu và quyền riêng tư

Migration `20261125130000_in_app_notifications.sql` tạo:

| Bảng | Vai trò | Quyền đọc |
|---|---|---|
| `platform_admins` | Registry quyền cấp nền tảng | Không cấp quyền table cho application roles; provisioning chỉ qua trusted database-owner operation cho tới Module 6 |
| `workspace_notification_events` | Nội dung event thuộc Workspace; một event cho mỗi audit log được hỗ trợ | Platform Admin SELECT-only qua RLS |
| `notifications` | Inbox delivery theo user và `read_at` | Chỉ recipient đọc; không cấp direct UPDATE |
| `notification_preferences` | Hai tùy chọn notification có thể tắt | Chỉ user sở hữu row đọc/sửa |

`workspace_notification_events` được tách khỏi `notifications` để Platform Admin đọc được nội dung Workspace event mà không mặc nhiên đọc inbox, trạng thái đã đọc/chưa đọc hoặc preference cá nhân của người khác.

`workspace_audit_logs` tiếp tục append-only. Module 5 chỉ bổ sung policy SELECT cho Platform Admin; không cấp direct insert/update/delete. `workspace_invitations` không có direct table grant; Platform Admin chỉ xem projection qua `list_workspace_invitations`, không trả token hash.

## Platform Admin — read-only Workspace access

- `platform_admins` là miền quyền độc lập, không phải Workspace role.
- `private.is_platform_admin()` đọc registry từ server/database context.
- `private.can_read_workspace(workspace_id)` cho phép membership hiện tại **hoặc** Platform Admin đọc.
- RLS trên `workspaces` và `workspace_members` dùng helper read-only này.
- `list_workspace_members` cho phép Platform Admin đọc member projection.
- `list_workspace_invitations` cho phép Owner hoặc Platform Admin đọc projection đã loại token hash.
- Platform Admin đọc Workspace audit và Workspace notification event content.
- Mutation RPC vẫn kiểm tra `private.current_workspace_role(...)` hoặc Owner như trước. Không nâng Platform Admin thành Owner và không cấp quyền ghi/sửa/xóa/thực hiện hành động thay user.
- Chưa có Admin UI hoặc trusted bootstrap flow. Migration không cấp INSERT/UPDATE/DELETE `platform_admins` cho `authenticated`, `anon` hoặc `service_role`; provisioning hiện cần thao tác trusted bởi database owner. Không tạo public self-escalation.

## Event catalog

| Audit action | Event type | Recipient | Preference |
|---|---|---|---|
| `member_invited` | `invitation_received` | Auth user có email khớp invitation; không tạo recipient giả khi email chưa thuộc Auth user | `invitation_updates_enabled` |
| `invitation_revoked` | `invitation_revoked` | Auth user có email khớp invitation | `invitation_updates_enabled` |
| `invitation_accepted` | `invitation_accepted` | Người tạo invitation, trừ actor | `invitation_updates_enabled` |
| `member_removed` | `member_removed` | User bị gỡ | Bắt buộc |
| `member_role_changed` | `member_role_changed` | User được đổi role | Bắt buộc |
| `owner_transferred` | `owner_transferred` | Owner mới | Bắt buộc |
| `workspace_updated` | `workspace_updated` | Thành viên còn lại, trừ actor | `workspace_activity_enabled` |
| `workspace_slug_changed` | `workspace_slug_changed` | Thành viên còn lại, trừ actor | `workspace_activity_enabled` |
| `workspace_archived` | `workspace_archived` | Thành viên còn lại, trừ actor | Bắt buộc |
| `workspace_restored` | `workspace_restored` | Thành viên còn lại, trừ actor | Bắt buộc |

`workspace_created` không gửi notification cho actor tạo Workspace. Những thay đổi bảo mật/quyền truy cập và vòng đời không thể bị tắt qua preference thông thường. Các event được tạo từ audit trigger trong cùng transaction; lỗi tạo event/inbox row làm rollback thao tác ghi audit/business transaction.

## API/RPC

- `list_my_notifications(limit, before_created_at, before_id, filter)` — chỉ trả inbox của `auth.uid()`, kiểm tra limit/filter/cursor, order DESC theo `(created_at,id)`.
- `count_my_unread_notifications()` — unread count của user hiện tại.
- `mark_notification_read(notification_id)` — chỉ cập nhật row có `recipient_user_id = auth.uid()`.
- `mark_all_notifications_read()` — chỉ cập nhật unread rows của user hiện tại.
- Không có RPC nhận recipient ID tùy ý từ client.

## Retention và giới hạn

Module 5 không xóa Workspace event/audit tự động. FK giữ event gắn với Workspace/audit; inbox rows cascade theo Auth user deletion sau khi quy trình account deletion được duyệt. Retention/anonymization/backup/legal hold là policy gate riêng, không giả định thời hạn trong module này.

## Kiểm thử

`supabase/tests/workspace_notifications.test.sql` kiểm tra invite/accept notification, actor exclusion, security notice không tắt được, inbox/read-state isolation, read RPC, Platform Admin read-only Workspace access và non-member isolation. Chưa có kết quả chạy test trong Local sau khi thêm migration; phải chạy trước khi đánh dấu Module 5 QA PASS.
