# Database migrations — OBSIDIAN NETWORK

**Checkpoint read-only:** 01/01/2027  
**Supabase project:** `bgmyndhwlkglqrvfunsx` · **Region:** `ap-southeast-2` · **PostgreSQL:** `17.12.0.002` · **Status:** `ACTIVE_HEALTHY`

## 1. Trạng thái hiện tại — verified read-only 01/01/2027

Đối chiếu source `supabase/migrations/` với migration history Hosted và catalog PostgreSQL:

- Repository có **18 migration source**; Supabase Hosted có **18 migration đã áp dụng**, khớp **18/18 version và tên migration**. Migration mới nhất: `20261231234246_projects_tasks_and_account_deletion_fk_indexes`.
- Migration `20261231234246` chỉ bổ sung 7 B-tree indexes cho FK; không sửa hàng dữ liệu, grants, policies, functions hoặc Auth settings.
- Bảy index đã xác minh trên Hosted: `account_deletion_requests(user_id)`, `workspace_projects(created_by)`, `workspace_projects(updated_by)`, `workspace_tasks(archived_by)`, `workspace_tasks(created_by)`, `workspace_tasks(project_id, workspace_id)`, `workspace_tasks(updated_by)`.
- Không còn migration source nào đang chờ áp dụng. Hai migration `20261230002850_fix_account_deletion_claim_output_column_ambiguity` và `20261231120000_projects_tasks_role_boundaries` đều đã có trong Hosted history trước migration index này.
- Catalog xác nhận **18/18 public tables bật RLS**; không có direct `SELECT` grant cho `anon`, không có direct `INSERT/UPDATE/DELETE` grant cho `authenticated`.
- Performance Advisor sau migration không còn finding `unindexed_foreign_keys`. FK assignee nullable được cover bởi partial index `(workspace_id, assignee_user_id) WHERE assignee_user_id IS NOT NULL`; index chỉ bỏ qua rows assignee NULL, vốn không phải reference trong FK.
- Còn 13 finding `unused_index` mức INFO trong snapshot workload hiện tại. Không drop index chỉ vì chưa được dùng trong thời gian ngắn; cần đo workload và query plan trước.

Migration history equality không thay thế kiểm tra schema, function body, policies, ACL hoặc runtime acceptance. Các kiểm thử pgTAP cần PostgreSQL target cô lập; không chạy `supabase/tests/*.sql` trên Supabase Hosted.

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
| `20261228064651` | `account_deletion_atomic_claim` | Atomic claim/retry/renew/release trước Auth deletion; recovery lease và finalizer server-only |
| `20261230002850` | `fix_account_deletion_claim_output_column_ambiguity` | Sửa ambiguity do output-column trùng tên trong claim/retry RPC (đã áp dụng Hosted) |
| `20261230100000` | `workspace_projects_tasks` | Projects, Tasks, tenant-scoped RLS, assignee cleanup, archive/restore và RPC (đã áp dụng Hosted) |
| `20261231120000` | `projects_tasks_role_boundaries` | Owner quản lý Project/Task; Member tự tạo việc và chỉ cập nhật tiến độ việc được giao; hoàn thành Project có điều kiện (đã áp dụng Hosted) |
| `20261231234246` | `projects_tasks_and_account_deletion_fk_indexes` | Bổ sung 7 B-tree supporting indexes cho các foreign key còn thiếu |

## 3. Schema source và Hosted

- Hosted catalog follow-up có 18 public tables; 18/18 bật RLS, gồm `workspace_projects` và `workspace_tasks` sau migration `20261230100000`.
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
