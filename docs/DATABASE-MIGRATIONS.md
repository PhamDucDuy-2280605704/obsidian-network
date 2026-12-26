# Database migrations — OBSIDIAN NETWORK

- **Checkpoint:** 26/12/2026
- **Supabase project:** `bgmyndhwlkglqrvfunsx`
- **Region:** `ap-southeast-2`
- **Database:** PostgreSQL `17.12.0.002`
- **Project status:** `ACTIVE_HEALTHY`

## Trạng thái migration hiện tại

Đã đối chiếu trực tiếp:

- Source `master`: `d048a0dc49d15d10944eaf0110ef908f8fb32cc5`.
- Source có 12 migration.
- Supabase Hosted migration history có đủ 12 version tương ứng.
- Version mới nhất: `20261224124408_account_deletion_finalization`.
- Không apply migration, thay schema/grants, thay Auth settings hoặc ghi dữ liệu trong lượt kiểm tra 26/12.

Migration history equality chứng minh version đã được ghi nhận; không tự chứng minh toàn bộ runtime/browser flows đã được nghiệm thu.

## Danh sách migration trong source và Hosted history

| Version | Migration | Mục đích |
|---|---|---|
| `20261122131621` | `profiles_and_account_deletion_requests` | Profile và request xóa tài khoản |
| `20261122155346` | `backfill_existing_user_profiles` | Backfill profile cho Auth users cũ |
| `20261123163755` | `workspace_core` | Workspace, membership, Owner invariant, audit và RPC cốt lõi |
| `20261124162332` | `workspace_invitations` | Invitation, token hash, expiry, accept/revoke/resend và delivery tracking |
| `20261125130000` | `in_app_notifications` | Personal notifications, preferences, Workspace events và RLS/RPC |
| `20261212120000` | `platform_admin_readonly_console` | Platform Admin registry, read-only Workspace console và access projection |
| `20261223120000` | `separate_admin_portal` | Admin Portal/session riêng, settings, system notifications và Admin actions |
| `20261223130000` | `deletion_email_confirmation` | Email-confirmed self-service account deletion |
| `20261224102827` | `admin_system_notification_audit_atomic` | Atomic create/delete system notification và audit RPC |
| `20261224114431` | `admin_profiles_service_role_read` | Admin profile lookup server-side qua `service_role` |
| `20261224124352` | `foreign_key_supporting_indexes` | 17 B-tree indexes hỗ trợ FK |
| `20261224124408` | `account_deletion_finalization` | Service-role-only finalizer cho retained deletion request |

## Hosted catalog snapshot 26/12

- 16/16 bảng `public` bật RLS.
- 36 hàm `SECURITY DEFINER`; cả 36 pin `search_path` rỗng.
- `anon` EXECUTE: 0; `PUBLIC` EXECUTE: 0.
- 31 hàm callable bởi `authenticated`; phải review theo từng hàm, không REVOKE hàng loạt.
- Bốn RPC server-only đã kiểm tra ACL: `admin_create_system_notification`, `admin_delete_system_notification`, `complete_account_deletion_request`, `record_workspace_invitation_delivery`. Cả bốn không cho `anon`/`authenticated`/`PUBLIC`; `service_role` có EXECUTE.
- Sáu bảng RLS-enabled/no-policy không có quyền CRUD trực tiếp cho `anon`/`authenticated`; chúng được quản lý qua server/RPC path.
- Advisor snapshot: Leaked Password Protection disabled; 31 authenticated SECURITY DEFINER notices; 6 RLS no-policy findings; 6 unused-index notices.

## V4 — foreign-key supporting indexes

- Migration `20261224124352_foreign_key_supporting_indexes.sql` tạo 17 B-tree indexes cho các FK child columns.
- Handoff 24/12 ghi nhận 17/17 index được xác minh hợp lệ tại thời điểm đó.
- Snapshot Advisor 26/12 vẫn liệt kê 6 unused-index notices; đây là snapshot usage, không phải bằng chứng index sai.
- Không drop index chỉ từ một lần thống kê ít traffic. Cần xem query plans/workload trong thời gian đủ dài và review FK/query impact.

## V5 — account deletion finalization

RPC: `public.complete_account_deletion_request(uuid)`.

- `SECURITY DEFINER`, `search_path = ''`.
- EXECUTE chỉ cho `service_role`, không cho `PUBLIC`, `anon` hoặc `authenticated`.
- Chỉ finalize sau khi Auth user đã detach, confirmation token đã được xác nhận và trạng thái request thỏa điều kiện.
- Chuyển request sang `fulfilled`, dọn token hash/expiry, idempotent.
- Nếu Auth deletion thành công nhưng finalization không xác nhận được, UI báo trạng thái reconciliation `ok-untracked`; không báo sai Auth deletion thất bại.
- Đây là bookkeeping cuối luồng self-service; không phải Admin approval/review workflow.

## Quy trình thay đổi database về sau

1. Xác định đúng Hosted project ID.
2. Đọc migration history, schema, PK/FK, indexes, functions, triggers, RLS, grants và policies.
3. Đánh giá actor/scope, compatibility ngược, data impact và rollback.
4. Tách thao tác read-only, DDL/schema, ACL/grants và data writes.
5. Thiết kế migration và SQL regression tests; kiểm tra version theo Supabase CLI hiện hành.
6. Xin phê duyệt rõ ràng trước khi apply migration hoặc thay đổi Hosted.
7. Sau khi được duyệt, xác minh migration history và catalog trước/sau.

Không dùng Docker, không chạy `supabase start`, không dựng Supabase Local và không tự chạy `db reset`, `db push`, migration apply, truncate hoặc SQL write.
