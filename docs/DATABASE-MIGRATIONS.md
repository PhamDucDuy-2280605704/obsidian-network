# Database migrations — OBSIDIAN NETWORK

**Checkpoint read-only:** 31/12/2026  
**Supabase project:** `bgmyndhwlkglqrvfunsx` · **Region:** `ap-southeast-2` · **PostgreSQL:** `17.12.0.002` · **Status:** `ACTIVE_HEALTHY`

## 1. Trạng thái hiện tại — verified follow-up 31/12/2026

Đối chiếu source hiện có trong archive với Supabase Hosted migration history:

- `supabase/migrations/` có **17 migration source**: 15 version đã khớp Hosted và 2 migration follow-up còn pending.
- Sau khi migration Projects & Tasks nền được áp dụng riêng theo phê duyệt, **15/15 source migrations khớp Hosted history**. Hai migration mới hơn vẫn đang chờ review/approval và chưa áp dụng.
- Supabase Hosted đã áp dụng **15 migration**, đến `20261230100000_workspace_projects_tasks`.
- Hai migration source đang chờ review/approval, **chưa áp dụng trên Hosted**:
  - `20261230002850_fix_account_deletion_claim_output_column_ambiguity` — sửa ambiguity trong output-column của Account Deletion claim/retry RPC.
  - `20261231120000_projects_tasks_role_boundaries` — siết quyền Owner/Member, thêm progress-only RPC cho Member và điều kiện hoàn thành Project.
- `public.workspace_projects`, `public.workspace_tasks` và các RPC nền Project/Task đã tồn tại trên Hosted; cả hai bảng bật RLS. Migration role-boundary mới chưa được áp dụng, do đó quy tắc Owner-only/Member-progress-only trong source local chưa có hiệu lực trên Hosted.
- Truy vấn read-only xác nhận Hosted `claim_account_deletion_request(text)` và `retry_account_deletion_claim(text)` vẫn ở bản trước migration `20261230002850`.
- Không có lệnh `db push`, apply migration, DDL, DML, GRANT/REVOKE, RLS hoặc thay đổi Auth settings nào được thực hiện trong lần rà soát này.
- Projects & Tasks base migration đã được áp dụng riêng theo phê duyệt; Account Deletion claim fix và role-boundary follow-up vẫn chưa được áp dụng chỉ vì source/migration tồn tại trong repository.

Migration history equality không thay thế kiểm tra schema, function body, constraints hoặc runtime acceptance. Chi tiết security catalog duy trì trong `docs/SECURITY.md`. Ứng dụng local có thể kết nối Hosted bằng URL/publishable key và server-only secret key; chức năng phụ thuộc hai migration còn chờ duyệt vẫn chưa sẵn sàng cho đến khi các migration được review và apply riêng.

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
| `20261230002850` | `fix_account_deletion_claim_output_column_ambiguity` | Sửa ambiguity do output-column trùng tên trong claim/retry RPC (pending Hosted) |
| `20261230100000` | `workspace_projects_tasks` | Projects, Tasks, tenant-scoped RLS, assignee cleanup, archive/restore và RPC (đã áp dụng Hosted) |
| `20261231120000` | `projects_tasks_role_boundaries` | Owner quản lý Project/Task; Member tự tạo việc và chỉ cập nhật tiến độ việc được giao; hoàn thành Project có điều kiện (pending Hosted) |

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
