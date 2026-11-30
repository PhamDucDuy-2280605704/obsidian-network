# ERD — Mô hình dữ liệu logic mục tiêu

Mô hình source hiện có **10 bảng**: 2 bảng Auth, 3 bảng Workspace core, 1 bảng invitation, 1 bảng Platform Admin registry và 3 bảng notification. ERD mục tiêu hiển thị thêm 2 bảng cấp nền tảng (`admin_audit_logs`, `security_events`) chưa được triển khai. Baseline ngày 21/11/2026 ghi nhận `public_table_count = 0` trước khi Module 2 migrations được apply; source hiện có hai migration Auth cho `profiles` và `account_deletion_requests`, đã được người dùng xác nhận apply/test trên Supabase Local. Module 4 migrations đã được người dùng xác nhận có trong Local migration history; QA Module 4 trước đó đã được nghiệm thu riêng. Module 5 source đã thêm Workspace notification events, personal inbox/preferences và Platform Admin read-only registry/policies; Admin UI, trusted bootstrap, admin audit và security events vẫn là phần việc sau.

Đặc tả chi tiết schema, RBAC, RLS và invariant Module 4: [`MODULE-4-WORKSPACE-SPEC.md`](./MODULE-4-WORKSPACE-SPEC.md).

## Các bảng

Trong danh sách dưới đây, `admin_audit_logs` và `security_events` là bảng mục tiêu cho Module 6, chưa được tạo bởi migration Module 5.

1. `profiles`: hồ sơ mở rộng, quan hệ 0..1 với `auth.users`.
2. `platform_admins`: quyền Platform Admin tách riêng khỏi workspace role; không cho public tự đăng ký/nâng quyền.
3. `workspaces`: thông tin Workspace, trạng thái `active`/`archived`, thời điểm archive và actor tương ứng.
4. `workspace_members`: liên kết user–Workspace với role `owner`, `member`, `viewer`.
5. `workspace_invitations`: email được mời, role được cấp khi accept, token hash, thời điểm hết hạn, accepted/revoked state.
6. `workspace_notification_events`: Workspace-owned event content, nguồn từ audit log, Platform Admin đọc toàn nền tảng.
7. `notifications`: personal inbox delivery và read state theo recipient.
8. `notification_preferences`: preference riêng của user; Platform Admin không tự động đọc preferences của người khác.
9. `admin_audit_logs`: audit append-only cho thao tác quản trị cấp nền tảng.
10. `workspace_audit_logs`: audit append-only cho thao tác nhạy cảm trong từng Workspace.
11. `security_events`: security event append-only, actor nullable cho system/anonymous và metadata redacted.
12. `account_deletion_requests`: yêu cầu xóa tài khoản, trạng thái review, reviewer, quyết định và thời điểm fulfil; không trực tiếp xóa user khi request được gửi.

## Các quan hệ chính

- `auth.users` — `profiles`: 1–0..1.
- `auth.users` — `platform_admins`: 1–0..1.
- `auth.users` — `workspace_members`: 1–N; `workspaces` — `workspace_members`: 1–N.
- `workspaces` — `workspace_invitations`: 1–N.
- `workspaces` — `workspace_audit_logs`: 1–N.
- `workspace_audit_logs` — `workspace_notification_events`: 1–0..1 theo audit event được hỗ trợ; `workspace_notification_events` — `notifications`: 1–N recipients.
- `auth.users` — `notifications`: recipient 1–N; `auth.users` — `notification_preferences`: 1–0..1.
- `auth.users` — `admin_audit_logs` / `workspace_audit_logs` / `security_events`: actor 1–N hoặc nullable cho system event.
- `auth.users` — `account_deletion_requests`: requester 1–N về lịch sử; tối đa một request đang mở theo user.

## ERD Mermaid

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : profile
  AUTH_USERS ||--o| PLATFORM_ADMINS : platform_role
  AUTH_USERS ||--o{ WORKSPACE_MEMBERS : joins
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
  WORKSPACES ||--o{ WORKSPACE_INVITATIONS : invites
  WORKSPACES ||--o{ WORKSPACE_AUDIT_LOGS : records
  WORKSPACE_AUDIT_LOGS ||--o| WORKSPACE_NOTIFICATION_EVENTS : emits
  WORKSPACE_NOTIFICATION_EVENTS ||--o{ NOTIFICATIONS : delivers
  AUTH_USERS ||--o{ NOTIFICATIONS : receives
  AUTH_USERS ||--o| NOTIFICATION_PREFERENCES : configures
  AUTH_USERS o|--o{ ADMIN_AUDIT_LOGS : acts
  AUTH_USERS o|--o{ SECURITY_EVENTS : triggers
  AUTH_USERS ||--o{ ACCOUNT_DELETION_REQUESTS : requests
  PLATFORM_ADMINS o|--o{ ACCOUNT_DELETION_REQUESTS : reviews
```

## Invariant và constraint bắt buộc

### Workspace roles, Owner và Platform Admin

- Workspace có đúng ba role `owner`, `member`, `viewer`; không có Workspace Admin. Platform Admin là miền quyền cấp nền tảng độc lập.

### Workspace và Owner

- `workspace_members` có khóa duy nhất cho cặp `(workspace_id, user_id)`.
- Mỗi Workspace chỉ có một membership mang role `owner` tại một thời điểm; cần unique partial index phù hợp và transaction/row lock cho mọi thay đổi role/transfer.
- Luồng tạo Workspace phải tạo Workspace và Owner membership trong cùng transaction.
- Không cho phép xóa, hạ role hoặc vô hiệu hóa Owner cuối cùng. Chuyển Owner phải cập nhật Owner cũ và Owner mới atomic, không có trạng thái trung gian mất Owner.
- Tính chất “đúng một Owner” phải được bảo vệ cả ở database và trusted server path; UI không phải security boundary.

<!-- OBSIDIAN OWNER MEMBERSHIP ERD START -->
### Phạm vi membership

- `workspace_members` là bảng liên kết user–Workspace. Gỡ một người khỏi Workspace chỉ xóa đúng hàng có cả `workspace_id` và `user_id` tương ứng.
- Không cascade thao tác gỡ membership thành xóa `auth.users` hoặc `profiles`; các hàng membership ở Workspace khác phải giữ nguyên.
- RLS cho DELETE phải xác minh actor là Owner trong cùng `workspace_id` với hàng mục tiêu. Không dùng quyền Owner ở Workspace A để xóa hàng membership của Workspace B.
- Không cho DELETE hàng Owner duy nhất; chuyển Owner phải atomic và có kiểm tra invariant.
<!-- OBSIDIAN OWNER MEMBERSHIP ERD END -->

### Workspace archive

- Archive chỉ đổi trạng thái và metadata, không physical-delete Workspace hoặc dữ liệu liên quan.
- Archived Workspace không nhận invitation mới và không cho phép ordinary business writes; restore phải qua quyền Owner và audit.
- Không có scheduled purge tự động trong release hiện tại. Thời hạn retention cụ thể cho bản backup/log vẫn cần policy riêng.

### Invitation

- Chỉ lưu token hash; raw token chỉ xuất hiện trong đường truyền gửi tới người nhận.
- `expires_at` được tính là `created_at + 7 days`.
- Accept phải kiểm tra token tồn tại, chưa hết hạn, chưa revoke/chưa accept, email người dùng đã xác minh khớp invite; chống replay và concurrent accept bằng transaction/constraint.

### Account deletion request

- Bảng request tối thiểu cần `id`, requester, `status`, `requested_at`, reviewer, `reviewed_at`, quyết định/lý do ở mức dữ liệu được phép lưu và `fulfilled_at`.
- Trạng thái đề xuất: `requested` → `under_review` → `approved` hoặc `rejected`; `approved` chỉ chuyển `fulfilled` sau khi quy trình fulfil hoàn tất. Status transition do server/Platform Admin được phép thực hiện.
- Mỗi user chỉ có tối đa một request chưa kết thúc; user chỉ đọc request của chính mình; không có client-side UPDATE trực tiếp vào status/reviewer/fulfilled fields.
- Submit request không tự xóa `auth.users`, profiles, membership, audit hoặc dữ liệu Workspace.
- Trước fulfil phải giải quyết Workspace mà requester là Owner, bảo vệ Platform Admin cuối cùng, invitation đang mở và policy retention. Quy tắc FK cuối cùng, anonymization, backup erasure và thời hạn lưu request cần review trước migration.

## ERD và policy còn cần chốt trước migration

- Chính sách slug đã được chốt trong `MODULE-4-WORKSPACE-SPEC.md`: lowercase ASCII, 3–48 ký tự, unique toàn hệ thống, Owner được đổi.
- Local SMTP/Mailpit và production Resend adapters có trong source; Local success/failure/resend và production provider configuration vẫn cần nghiệm thu.
- Các notification type và preference thông thường đã được chuẩn hóa trong `MODULE-5-NOTIFICATIONS-SPEC.md`; security/access notices không thể bị tắt.
- Trusted bootstrap Platform Admin và quy trình break-glass.
- Thời hạn xử lý account deletion request, dữ liệu phải giữ/anonymize/xóa, legal hold và backup retention.
- Cách xử lý tài khoản có nhiều Workspace, quyền Platform Admin và pending invitation khi fulfil.
