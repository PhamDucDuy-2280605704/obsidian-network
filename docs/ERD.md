# ERD — OBSIDIAN NETWORK

**Snapshot:** 31/12/2026. Nội dung hiện tại phản ánh Hosted catalog sau khi migration Projects & Tasks nền được áp dụng; migration role-boundary vẫn pending.

## Inventory hiện tại

Schema `public` có **18 bảng** và cả 18 đều bật Row Level Security (RLS). `auth.users` thuộc schema `auth`, không nằm trong con số 18.

| Nhóm | Bảng |
|---|---|
| Account | `profiles`, `account_deletion_requests`, `account_deletion_confirmations` |
| Platform Admin | `platform_admins`, `platform_admin_access_logs`, `platform_admin_action_logs`, `system_settings` |
| System notifications | `system_notifications`, `system_notification_reads` |
| Workspace | `workspaces`, `workspace_members`, `workspace_invitations`, `workspace_audit_logs`, `workspace_projects`, `workspace_tasks` |
| Workspace notifications | `workspace_notification_events`, `notifications`, `notification_preferences` |

Không có bảng `admin_audit_logs` hoặc `security_events` trong schema `public` hiện tại. Audit cấp Platform Admin được lưu trong `platform_admin_action_logs`; audit theo Workspace được lưu trong `workspace_audit_logs`.

## Projects & Tasks — bảng nền đã triển khai; role-boundary đang chờ

Migration `20261230100000_workspace_projects_tasks.sql` đã được áp dụng trên Supabase Hosted. Hai bảng `workspace_projects` và `workspace_tasks` hiện thuộc schema `public`, bật RLS và được giới hạn đọc theo membership. Migration follow-up `20261231120000_projects_tasks_role_boundaries.sql` vẫn pending; các quy tắc Owner-only/Member-progress-only trong source local chưa được coi là quyền đang hoạt động trên Hosted cho đến khi migration này được review và apply riêng.

- `workspaces` → `workspace_projects`: một Workspace có nhiều Project.
- `workspace_projects` → `workspace_tasks`: một Project có nhiều Task; composite FK `(project_id, workspace_id)` buộc Task và Project thuộc cùng Workspace.
- `workspace_members` → `workspace_tasks`: composite FK `(workspace_id, assignee_user_id)` giới hạn assignee vào membership của cùng Workspace; xóa membership chỉ đặt `assignee_user_id` thành NULL, không xóa Task hoặc Workspace.

## Quan hệ dữ liệu chính

- `auth.users` — `profiles`: quan hệ 1–0..1; profile được tạo/backfill theo Auth user.
- `auth.users` — `platform_admins`: quan hệ 1–0..1; `platform_admins.user_id` dùng FK `ON DELETE RESTRICT` để bảo vệ tài khoản Platform Admin.
- `auth.users` — `account_deletion_requests`: request giữ lại sau Auth deletion bằng `ON DELETE SET NULL`.
- `account_deletion_requests` — `account_deletion_confirmations`: một request có bản ghi xác nhận tương ứng; xóa request sẽ cascade confirmations.
- `auth.users` — `workspaces`: `created_by`, `archived_by` là actor metadata.
- `workspaces` — `workspace_members`: nhiều membership; khóa chính ghép `(workspace_id, user_id)`.
- `auth.users` — `workspace_members`: membership thuộc user; FK Restrict bảo vệ quan hệ đang hoạt động.
- `workspaces` — `workspace_invitations`: nhiều invitation; FK Restrict.
- `workspaces` — `workspace_audit_logs`: nhiều log; FK Restrict.
- `workspaces` — `workspace_projects`: nhiều Project (đã triển khai Hosted).
- `workspace_projects` — `workspace_tasks`: nhiều Task; composite FK bảo đảm tenant đồng nhất (đã triển khai Hosted).
- `workspace_members` — `workspace_tasks`: assignee thuộc đúng membership; xóa membership làm NULL assignee (đã triển khai Hosted).
- `workspace_audit_logs` — `workspace_notification_events`: notification event tham chiếu audit event.
- `workspace_notification_events` — `notifications`: một event có nhiều recipient delivery; xóa event cascade delivery.
- `auth.users` — `notifications`: mỗi delivery có recipient user.
- `auth.users` — `notification_preferences`: tùy chỉnh của chính user.
- `system_notifications` — `system_notification_reads`: read marker theo từng user; xóa notification cascade markers.
- `auth.users` — `system_notification_reads`: read marker thuộc user.
- `auth.users` — `system_notifications`: creator và optional target; targeted notification được cascade theo target user.
- `auth.users` — `platform_admin_action_logs`: actor và optional target, FK giữ audit bằng `SET NULL`.
- `auth.users` — `platform_admin_access_logs`: actor/workspace access history, FK giữ log bằng `SET NULL`.
- `auth.users` — `system_settings`: `updated_by` là actor metadata.

## ERD Mermaid

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : profile
  AUTH_USERS ||--o| PLATFORM_ADMINS : platform_role
  AUTH_USERS ||--o{ ACCOUNT_DELETION_REQUESTS : requests
  ACCOUNT_DELETION_REQUESTS ||--o| ACCOUNT_DELETION_CONFIRMATIONS : confirms

  AUTH_USERS ||--o{ WORKSPACES : creates_or_archives
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
  AUTH_USERS ||--o{ WORKSPACE_MEMBERS : joins
  WORKSPACES ||--o{ WORKSPACE_INVITATIONS : invites
  WORKSPACES ||--o{ WORKSPACE_AUDIT_LOGS : records
  WORKSPACES ||--o{ WORKSPACE_PROJECTS : contains
  WORKSPACE_PROJECTS ||--o{ WORKSPACE_TASKS : groups
  WORKSPACE_MEMBERS ||--o{ WORKSPACE_TASKS : assigned_within_workspace
  WORKSPACE_AUDIT_LOGS ||--o| WORKSPACE_NOTIFICATION_EVENTS : emits
  WORKSPACE_NOTIFICATION_EVENTS ||--o{ NOTIFICATIONS : delivers
  AUTH_USERS ||--o{ NOTIFICATIONS : receives
  AUTH_USERS ||--o| NOTIFICATION_PREFERENCES : configures

  AUTH_USERS ||--o{ SYSTEM_NOTIFICATIONS : creates_or_targets
  SYSTEM_NOTIFICATIONS ||--o{ SYSTEM_NOTIFICATION_READS : has_reads
  AUTH_USERS ||--o{ SYSTEM_NOTIFICATION_READS : reads

  AUTH_USERS ||--o{ PLATFORM_ADMIN_ACTION_LOGS : acts
  AUTH_USERS ||--o{ PLATFORM_ADMIN_ACCESS_LOGS : accesses
  AUTH_USERS ||--o{ SYSTEM_SETTINGS : updates
```

## Invariant bảo mật và nghiệp vụ

### Workspace Owner và membership

- Chỉ có ba role Workspace: `owner`, `member`, `viewer`.
- Mỗi Workspace có đúng một Owner. Database constraint/index và transaction/RPC bảo vệ invariant; frontend không phải security boundary.
- Gỡ thành viên chỉ tác động membership của đúng Workspace; không xóa Auth user, profile hoặc membership ở Workspace khác.
- Invitation chỉ tạo qua RPC, chỉ cấp `member`/`viewer`, lưu token hash, hạn 7 ngày và accept sau khi xác minh email khớp.

### Projects & Tasks — deployed schema, role-boundary follow-up pending

- Migration nền `20261230100000` đã triển khai các bảng, RLS, trigger và 8 RPC Project/Task trên Hosted. Base RPC hiện vẫn cho Owner/Member tạo và cập nhật Project/Task; Viewer chỉ đọc; Project archive/reopen do Owner.
- Follow-up `20261231120000` chưa áp dụng. Khi được duyệt và áp dụng, quyền mục tiêu là Owner quản lý Project/Task; Member chỉ tự tạo Task chuẩn cho mình và cập nhật trạng thái Task được giao; Viewer chỉ đọc; archive/restore Task chỉ Owner.
- Task chuyển `done` có `completed_at`; chuyển khỏi `done` xóa timestamp. Task archive/restore là soft state, không physical-delete. Project chỉ được hoàn thành khi tất cả Task chưa lưu trữ đã `done`.
- Các RPC ghim `search_path = ''`, thu hồi direct table DML và chỉ cấp execute cho `authenticated`; RLS giới hạn SELECT theo membership. Negative pgTAP được đặt trong `supabase/tests/workspace_projects_tasks.test.sql`.

### Platform Admin

- Platform Admin tách khỏi Workspace role.
- Quyền đọc Workspace không cấp quyền gọi mutation của Owner.
- Bảng Platform Admin server-managed không có policy RLS trực tiếp; catalog ACL đã xác nhận không cấp CRUD trực tiếp cho `anon`/`authenticated`.
- Thao tác Admin có audit ở `platform_admin_action_logs`; create/delete system notification dùng RPC atomic giữa notification và audit.

### Notifications

- `notifications` là delivery theo recipient, gắn Workspace event.
- `system_notifications` hỗ trợ broadcast (`target_user_id IS NULL`) hoặc gửi đến một tài khoản; RLS/logic truy vấn giới hạn nội dung theo recipient.
- Read markers của system notification gắn `(notification_id, user_id)`.
- Admin không tự động được đọc personal inbox/preferences của người dùng.

### Account deletion

- Request khởi tạo từ chính user và được xác nhận qua email.
- GET chỉ render bước xác nhận; POST tường minh mới gọi Auth Admin deletion.
- `complete_account_deletion_request(uuid)` chỉ cấp EXECUTE cho `service_role`, idempotent, chỉ finalize sau Auth deletion thành công và email token được xác nhận.
- Không có Admin review/approve/reject queue trong source hiện tại.

## RLS và table access snapshot

- 18/18 bảng `public` có `relrowsecurity = true` (Hosted snapshot 31/12/2026; bao gồm `workspace_projects` và `workspace_tasks`).
- 6 bảng không có policy: `account_deletion_confirmations`, `platform_admin_access_logs`, `platform_admin_action_logs`, `platform_admins`, `system_settings`, `workspace_invitations`.
- Kiểm tra ACL read-only xác nhận sáu bảng này không có quyền SELECT/INSERT/UPDATE/DELETE trực tiếp cho `anon` hoặc `authenticated`; chúng là bảng server/RPC-managed.
- Không thêm policy rộng để làm biến mất Advisor finding. Nếu thiết kế truy cập thay đổi, phải review threat model, grants và test trước.

## Giới hạn snapshot

ERD là inventory quan hệ, không phải bản sao đầy đủ mọi column/index/constraint. Catalog có thể thay đổi sau checkpoint; trước khi viết migration phải kiểm tra lại Hosted và source. Không dùng tài liệu này làm căn cứ tự động sửa database.


Trạng thái 16/16 tables RLS và 12/12 migrations matching là snapshot lịch sử ngày 27/12. Snapshot Hosted follow-up 31/12 hiện có 18/18 tables RLS và 15/15 migrations source khớp history; role-boundary migration vẫn pending.
