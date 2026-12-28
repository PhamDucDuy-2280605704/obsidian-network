# Database migrations — OBSIDIAN NETWORK

**Checkpoint read-only:** 28/12/2026  
**Supabase project:** `bgmyndhwlkglqrvfunsx` · **Region:** `ap-southeast-2` · **PostgreSQL:** `17.12.0.002` · **Status:** `ACTIVE_HEALTHY`

## 1. Trạng thái hiện tại

Đối chiếu read-only source migration filenames với Supabase Hosted migration history:

- `supabase/migrations/` có **14 migration**.
- Supabase Hosted migration history có đủ **14/14 version** tương ứng; **14/14 source migrations khớp Hosted history** sau khi căn chỉnh timestamp của atomic-claim migration.
- Version mới nhất: `20261228064651_account_deletion_atomic_claim`.
- Không có migration đang chờ apply tại thời điểm closeout.
- Hosted history/catalog/ACL chỉ được đọc để xác minh; closeout không apply migration, DDL, DML, grants, RLS, Auth settings hoặc thay dữ liệu Hosted.

Migration history equality không thay thế kiểm tra schema, function body, constraints hoặc runtime acceptance. Chi tiết security catalog duy trì duy nhất trong `docs/SECURITY.md`.



## 2. Migration inventory

| Version | Migration | Phạm vi |
|---|---|---|
| `20261122131621` | `profiles_and_account_deletion_requests` | Profile và yêu cầu xóa tài khoản |
| `20261122155346` | `backfill_existing_user_profiles` | Backfill profile cho Auth users hiện có |
| `20261123163755` | `workspace_core` | Workspace, membership, Owner invariant, audit và RPC cốt lõi |
| `20261124162332` | `workspace_invitations` | Invitation, token hash, expiry, accept/revoke/resend và delivery tracking |
| `20261125130000` | `in_app_notifications` | Personal notifications, preferences, Workspace events, RLS/RPC |
| `20261212120000` | `platform_admin_readonly_console` | Platform Admin registry, read-only Workspace console và access projection |
| `20261223120000` | `separate_admin_portal` | Admin Portal/session riêng, settings, System Notifications và Admin actions |
| `20261223130000` | `deletion_email_confirmation` | Email-confirmed self-service Account Deletion |
| `20261224102827` | `admin_system_notification_audit_atomic` | Atomic create/delete System Notification và audit RPC |
| `20261224114431` | `admin_profiles_service_role_read` | Admin profile lookup server-side qua `service_role` |
| `20261224124352` | `foreign_key_supporting_indexes` | 17 B-tree indexes hỗ trợ FK |
| `20261224124408` | `account_deletion_finalization` | Service-role-only finalizer cho retained deletion request |
| `20261227063319` | `system_notification_read_markers_server_managed` | Browser chỉ SELECT read markers; mọi ghi đi qua recipient-scoped RPC |
| `20261228064651` | `account_deletion_atomic_claim` | Atomic claim/retry/renew/release trước Auth deletion; recovery lease và finalizer service-role-only |

## 3. Schema source và Hosted

- 16 public tables; 16/16 bật RLS trong catalog checkpoint.
- ERD và quan hệ dữ liệu: `docs/ERD.md`.
- Security Definer, grants, policies, Advisor findings: `docs/SECURITY.md`.
- Workspace/Invitation constraints và RPC: `docs/WORKSPACES.md`.
- Personal/System Notifications: `docs/NOTIFICATIONS.md`.
- Account lifecycle/finalizer: `docs/AUTHENTICATION.md`.

Các finding về unused indexes là snapshot workload; không drop index chỉ dựa vào một lần thống kê. Không bulk-revoke authenticated-callable RPC; review caller, guard và ACL theo từng function.

## 4. Migrations là nguồn chuẩn duy nhất

- `supabase/migrations/` là migration source duy nhất; đây cũng là nguồn SQL migration duy nhất.
- Không tạo `supabase/migration-templates/` hoặc bản SQL template trùng với migration chính thức.
- Không sửa migration đã áp dụng lên Hosted; thay đổi mới phải dùng migration timestamp mới.
- `supabase/checks/` chỉ chứa truy vấn kiểm tra read-only.
- `supabase/tests/` chứa SQL/pgTAP integration tests.
- Không thêm fixture/dữ liệu cá nhân, query snippet tạm hoặc credentials vào repository.

## 5. Quy trình thay đổi database

1. Xác định đúng project ID và target.
2. Đọc Hosted migration history và đối chiếu với `supabase/migrations/`.
3. Kiểm tra schema, PK/FK, indexes, function body, trigger, RLS, grants và policies liên quan.
4. Đánh giá actor/resource scope, backwards compatibility, locking, data impact và rollback.
5. Viết migration mới cùng SQL regression tests; kiểm tra trên PostgreSQL test target riêng đã duyệt.
6. Xin phê duyệt rõ ràng trước mọi thao tác DDL, migration apply, ACL/grant, RLS/Auth config hoặc data write trên Hosted.
7. Sau thao tác được duyệt, xác minh lại migration history và catalog.

Không chạy trên Supabase Hosted các lệnh `db push`, migration apply, reset, truncate hoặc SQL write nếu chưa được phê duyệt cụ thể. Không dùng Docker/Supabase Local làm workflow mặc định của dự án; ba pgTAP runners hiện `SKIP` cho đến khi có PostgreSQL test target riêng. `SKIP` không được tính là PASS. Repository không cung cấp shortcut reset database.
