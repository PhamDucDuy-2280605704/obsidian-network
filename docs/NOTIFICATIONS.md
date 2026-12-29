# Notifications — đặc tả nghiệp vụ và bảo mật

## Trạng thái và ranh giới

- Personal In-app Notifications và preferences đã được triển khai trong source; schema/RPC nằm trong migration `20261125130000_in_app_notifications.sql`.
- Platform Admin System Notifications là tính năng riêng, dùng `system_notifications` và `system_notification_reads`; Admin UI nằm tại `src/app/admin/notifications/`.
- Các thao tác Admin create/delete dùng Server Actions + service-only atomic RPC và audit, được thêm ở migration `20261223120000_separate_admin_portal.sql` và `20261224102827_admin_system_notification_audit_atomic.sql`.
- Normal notification source coverage và production acceptance được ghi trong `docs/QUALITY-AND-ACCEPTANCE.md`. Dynamic recipient-isolation test trên hai tài khoản riêng vẫn `NOT RUN`; không gửi broadcast tới người dùng thật.

## Phạm vi

- Notification inbox tại `/notifications`.
- Lọc: tất cả, chưa đọc, đã đọc, lời mời, hoạt động Workspace, bảo mật/quyền.
- Cursor pagination theo cặp `(created_at, notification_id)`; mặc định 20 mục, tối đa 50 ở RPC.
- Mark one read và mark all read.
- Dashboard hiển thị tổng số chưa đọc bằng cách cộng hai RPC recipient-scoped `count_my_unread_notifications()` (Workspace) và `count_my_unread_system_notifications()` (System Notifications), đồng thời tách riêng từng nguồn; nếu một RPC không tải được, tổng không hiển thị một con số thiếu.
- Tùy chỉnh notification tại `/notifications/preferences`.
- Notification tạo từ audit event tin cậy của Workspace; không nhận title/body/event do client gửi.
- Chỉ in-app; không bật email notification campaign, browser push, native push hoặc realtime subscription.

## Mô hình dữ liệu và quyền riêng tư

Migration `20261125130000_in_app_notifications.sql` tạo:

| Bảng | Vai trò | Quyền đọc |
|---|---|---|
| `platform_admins` | Registry quyền cấp nền tảng | Không cấp quyền tự nâng role cho application users; provisioning chỉ qua trusted administrative path |
| `workspace_notification_events` | Nội dung event thuộc Workspace; một event cho mỗi audit log được hỗ trợ | Platform Admin SELECT-only qua RLS |
| `notifications` | Inbox delivery theo user và `read_at` | Chỉ recipient đọc; không cấp direct UPDATE |
| `notification_preferences` | Hai tùy chọn notification có thể tắt | Chỉ user sở hữu row đọc/sửa |

`workspace_notification_events` được tách khỏi `notifications` để Platform Admin đọc được nội dung Workspace event mà không mặc nhiên đọc inbox, trạng thái đã đọc/chưa đọc hoặc preference cá nhân của người khác.

`workspace_audit_logs` tiếp tục append-only. Migration notifications bổ sung policy SELECT cho Platform Admin; không cấp direct insert/update/delete. `workspace_invitations` không có direct table grant; Platform Admin chỉ xem projection qua `list_workspace_invitations`, không trả token hash.

## Platform Admin — read-only Workspace access

- `platform_admins` là miền quyền độc lập, không phải Workspace role.
- `private.is_platform_admin()` đọc registry từ server/database context.
- `private.can_read_workspace(workspace_id)` cho phép membership hiện tại **hoặc** Platform Admin đọc.
- RLS trên `workspaces` và `workspace_members` dùng helper read-only này.
- `list_workspace_members` cho phép Platform Admin đọc member projection.
- `list_workspace_invitations` cho phép Owner hoặc Platform Admin đọc projection đã loại token hash.
- Platform Admin đọc Workspace audit và Workspace notification event content.
- Mutation RPC vẫn kiểm tra `private.current_workspace_role(...)` hoặc Owner như trước. Không nâng Platform Admin thành Owner và không cấp quyền ghi/sửa/xóa/thực hiện hành động thay user.
- Admin UI riêng hiện có; quyền Platform Admin vẫn được kiểm tra server-side. Migration không cấp INSERT/UPDATE/DELETE `platform_admins` cho `authenticated`, `anon` hoặc `service_role`; provisioning không được mở thành public self-escalation.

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

## Platform Admin System Notifications

Đây là loại thông báo hệ thống riêng, không dùng chung bảng personal inbox `notifications`.

- Admin có thể tạo thông báo broadcast (`target_user_id IS NULL`) hoặc target một Auth user cụ thể.
- Danh sách của User chỉ trả broadcast và thông báo target đúng `auth.uid()`.
- Read state nằm trong `system_notification_reads`, được scope cho user đang đăng nhập.
- Trên Supabase Hosted, authenticated chỉ được SELECT read-marker của chính mình; không có quyền INSERT/UPDATE/DELETE trực tiếp và write policies cũ đã bị gỡ.
- Ghi trạng thái đã đọc chỉ qua `mark_my_system_notification_read(uuid)`, RPC kiểm tra notification broadcast hoặc target đúng người dùng hiện tại; `service_role` giữ quyền ghi phía server.
- Hosted migration đã áp dụng: `20261227063319_system_notification_read_markers_server_managed.sql`; source filename được căn chỉnh về cùng version.
- Create/delete dùng atomic service-role RPC; RPC kiểm tra actor là Platform Admin, validate title/content và ghi audit event trong cùng transaction.
- Xóa notification cascade read markers theo FK. Không gọi RPC service-only từ browser.
- UI Admin tại `/admin/notifications`; user view được cung cấp bởi system notification RPC/inbox integration hiện có.

## Retention và giới hạn

Personal Notifications không xóa Workspace event/audit tự động. FK giữ event gắn với Workspace/audit; inbox rows cascade theo Auth user deletion sau khi quy trình account deletion được duyệt. Retention/anonymization/backup/legal hold là policy gate riêng, không giả định thời hạn trong module này.

## Kiểm thử

`supabase/tests/workspace_notifications.test.sql` chứa pgTAP checks cho invite/accept notification, actor exclusion, security notice không tắt được, inbox/read-state isolation, read RPC, Platform Admin read-only Workspace access và non-member isolation. Các pgTAP assertions này chưa được chạy trong PostgreSQL test target riêng ở checkpoint hiện tại. Node/source regression được gom trong `kiem-thu/thong-bao-nguoi-dung.test.mjs` và `kiem-thu/nghiem-thu-bao-mat-workspace.test.mjs`. Dynamic System Notifications recipient-isolation acceptance vẫn `NOT RUN`; xem `docs/QUALITY-AND-ACCEPTANCE.md`.


## Quy tắc duy trì tài liệu

Đây là đặc tả nghiệp vụ. Status hiện tại và acceptance evidence nằm trong `QUALITY-AND-ACCEPTANCE.md`. Không tạo thêm bản spec cho từng patch; cập nhật tài liệu này khi mô hình recipient, read-state, preferences hoặc Platform Admin notification policy thay đổi.
