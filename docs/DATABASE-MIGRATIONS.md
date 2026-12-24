# Database migrations — OBSIDIAN NETWORK

## Trạng thái đã đối chiếu ngày 25/12/2026

- Project: Supabase Hosted `bgmyndhwlkglqrvfunsx`.
- Region: `ap-southeast-2`.
- Database: PostgreSQL 17.12.
- Project status: `ACTIVE_HEALTHY`.
- GitHub source `master`: `095b6307aeaba5e5962d20e6bc2a11e499c71904`.
- Source có 12 migration; Supabase Hosted migration history trả về đủ 12 version tương ứng, version mới nhất `20261224124408`.
- Trong lượt đối chiếu này chỉ đọc project status, migration history và catalog/Advisor; không apply migration, thay schema/grant hoặc sửa data.

Migration history equality chứng minh version đã được ghi nhận, không tự nó chứng minh mọi browser journey hoặc mọi nhánh authorization đã được nghiệm thu.

## Danh sách migration trong source và Hosted history

| Version | Migration | Mục đích |
|---|---|---|
| `20261122131621` | `profiles_and_account_deletion_requests` | Profile và request xóa tài khoản |
| `20261122155346` | `backfill_existing_user_profiles` | Backfill profile cho Auth users cũ |
| `20261123163755` | `workspace_core` | Workspace, membership, Owner invariant, audit và RPC cốt lõi |
| `20261124162332` | `workspace_invitations` | Invitation, token hash, expiry, accept/revoke/resend và delivery tracking |
| `20261125130000` | `in_app_notifications` | Personal notifications, preferences, Workspace notification events và RLS/RPC |
| `20261212120000` | `platform_admin_readonly_console` | Platform Admin registry, read-only Workspace console và audit/access projection |
| `20261223120000` | `separate_admin_portal` | Admin Portal/session riêng, settings, system notifications và Admin actions |
| `20261223130000` | `deletion_email_confirmation` | Email-confirmed self-service account deletion |
| `20261224102827` | `admin_system_notification_audit_atomic` | Atomic create/delete system notification và audit RPC |
| `20261224114431` | `admin_profiles_service_role_read` | Server-side Admin profile lookup qua `service_role` |
| `20261224124352` | `foreign_key_supporting_indexes` | 17 B-tree indexes hỗ trợ FK |
| `20261224124408` | `account_deletion_finalization` | Service-role-only finalizer cho retained deletion request |

## V4 — foreign-key supporting indexes

- Migration `20261224124352_foreign_key_supporting_indexes.sql` tạo 17 B-tree indexes cho FK child columns theo Advisor snapshot.
- Handoff ngày 24/12/2026 ghi nhận Hosted verification đủ 17/17 index hợp lệ (`indisvalid=true`) với đúng bảng/cột/definition.
- Advisor snapshot ngày 25/12 trả về 8 unused-index notices. Unused ở snapshot hiện tại không chứng minh index vô ích lâu dài; không tự drop. Theo dõi workload/queries trong thời gian đủ dài trước khi quyết định.

## V5 — account deletion finalization

RPC: `public.complete_account_deletion_request(uuid)`.

- `SECURITY DEFINER`, `search_path = ''`.
- EXECUTE chỉ cho `service_role`; không cho `PUBLIC`, `anon` hoặc `authenticated`.
- Chỉ finalize khi Auth user đã detach (`user_id IS NULL`), request vẫn `requested`, confirmation đã consume và chưa quá hạn.
- Chuyển request sang `fulfilled`, xóa `token_hash` và `expires_at`, giữ timestamp lịch sử tối thiểu.
- Idempotent: retry sau khi đã hoàn tất trả `true` mà không lặp side effect.
- Nếu Auth deletion thành công nhưng RPC finalization không xác nhận được, UI hiển thị `ok-untracked` để reconciliation.

## Quy trình an toàn cho thay đổi tương lai

1. Xác định đúng Hosted project ID trước khi đọc hoặc thay đổi.
2. Đọc migration hiện có, version, constraints, FK, indexes, functions, triggers, RLS policies và grants.
3. Review impact/compatibility; migration mới phải có thứ tự version do Supabase CLI tạo và SQL test phù hợp.
4. Phân biệt rõ thao tác read-only, DDL/schema, ACL/grants và data writes.
5. Không chạy `db reset`, truncate, destructive SQL hoặc apply migration Hosted khi chưa có phê duyệt rõ ràng.
6. Sau khi được duyệt, kiểm tra migration history trước/sau và xác minh kết quả thực tế.
7. Không dùng Docker/Supabase Local trong quy trình hiện tại của người dùng.

Các file `supabase/tests/*.sql` là SQL/pgTAP regression source. Không được báo PASS nếu chưa thực sự chạy trên PostgreSQL test target tương ứng. Read-only catalog review không thay thế pgTAP hoặc authenticated browser E2E.
