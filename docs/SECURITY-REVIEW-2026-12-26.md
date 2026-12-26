# OBSIDIAN NETWORK — Security Review

- **Review date:** 26/12/2026
- **Repository baseline:** `d048a0dc49d15d10944eaf0110ef908f8fb32cc5`
- **Supabase project:** `bgmyndhwlkglqrvfunsx` / PostgreSQL 17.12
- **Method:** GitHub source inspection và Supabase Hosted catalog/issue checks chỉ đọc. Không có DB write hoặc cấu hình bảo mật thay đổi.

## 1. Project, migrations và RLS

- Project status: `ACTIVE_HEALTHY`.
- Region: `ap-southeast-2`.
- 12/12 migration versions trong GitHub source có trong Hosted migration history.
- Schema `public`: 16 bảng; 16/16 bật RLS.

Migration history không chứng minh mọi role/session branch hoặc browser workflow đã được nghiệm thu.

## 2. SECURITY DEFINER và EXECUTE

Read-only catalog query:

| Chỉ số | Kết quả |
|---|---:|
| Public SECURITY DEFINER functions | 36 |
| Empty `search_path` | 36/36 |
| `anon` EXECUTE | 0 |
| `PUBLIC` EXECUTE | 0 |
| `authenticated` EXECUTE | 31 |
| Server-only RPCs được kiểm tra riêng | 4 |

Bốn server-only RPC:
- `admin_create_system_notification(uuid,text,text,uuid)`
- `admin_delete_system_notification(uuid,uuid)`
- `complete_account_deletion_request(uuid)`
- `record_workspace_invitation_delivery(uuid,text,text)`

Catalog cho thấy bốn function không cấp EXECUTE cho `anon`, `authenticated` hoặc `PUBLIC`; `service_role` được cấp EXECUTE.

31 authenticated-callable SECURITY DEFINER functions là warning cần review theo function body, actor, `auth.uid()`, Workspace scope và input constraints. Không bulk-REVOKE vì một số RPC là application entry points cần thiết. Không chuyển SECURITY INVOKER một cách máy móc.

## 3. RLS-enabled tables without direct policies

Sáu bảng:
- `account_deletion_confirmations`
- `platform_admin_access_logs`
- `platform_admin_action_logs`
- `platform_admins`
- `system_settings`
- `workspace_invitations`

Cả sáu bật RLS và có policy count bằng 0. Catalog ACL xác nhận `anon` và `authenticated` không có quyền SELECT/INSERT/UPDATE/DELETE trực tiếp. Đây là server/RPC-managed tables theo thiết kế hiện tại.

Không thêm policy rộng chỉ để xóa Advisor finding. Nếu direct client access được yêu cầu trong tương lai, phải thiết kế policy, grants, threat model và tests riêng.

## 4. Các vấn đề Advisor cần theo dõi

| Finding | Count/status | Hướng xử lý |
|---|---:|---|
| Leaked Password Protection disabled | 1 warning | Đánh giá setting/plan eligibility và UX; chưa tự bật |
| Authenticated SECURITY DEFINER | 31 | Review từng function, không bulk revoke |
| RLS enabled/no policy | 6 info | Xác minh ACL/server path; không policy rộng |
| Unused indexes | 6 info | Theo dõi workload/query plans; không drop từ một snapshot |

Advisor là cảnh báo và gợi ý; không tự nó chứng minh exploitable vulnerability hoặc index vô ích lâu dài.

## 5. Source controls reviewed

- `src/proxy.ts`: User/Admin route handling, session cookies tách biệt, fail-closed khi Auth config/role check lỗi.
- `src/lib/auth/portal-route-guards.ts`: API guards xác thực đúng portal và kiểm tra Platform Admin.
- `src/lib/supabase/service.ts`: server-only service role client, không cho publishable key bị dùng nhầm làm service secret.
- `src/app/admin/actions.ts`: Admin identity/server-side check, confirmation strings, audit events và privileged actions.
- `src/app/admin/notifications/actions.ts`: recipient validation và atomic create RPC.
- Workspace actions gọi RPC với server-authenticated user; SQL/RPC là nơi enforce Owner/Workspace scope.
- Notification inbox/preferences và system notification recipient scoping được duy trì riêng.

Static source review không thay dynamic authorization test cho mọi nhánh.

## 6. Notification atomicity

`admin_create_system_notification` và `admin_delete_system_notification` là SECURITY DEFINER, `search_path = ''`, xác minh actor trong `platform_admins` và thực hiện notification mutation cùng audit insert trong một PostgreSQL transaction. ACL chỉ cho `service_role` EXECUTE. SQL regression source tồn tại nhưng test target PostgreSQL/pgTAP chưa chạy trong checkpoint này.

## 7. Account deletion

- Self-service email confirmation, token hash, expiry 30 phút và resend cooldown 2 phút.
- GET chỉ render form; POST explicit consent consume token và gọi Auth Admin deletion.
- Finalizer `complete_account_deletion_request(uuid)` chỉ cho service_role, kiểm tra trạng thái/confirmation, idempotent.
- Không có Admin review/approve/reject queue.
- Destructive acceptance chưa chạy trong checkpoint này.

## 8. Evidence limits

- Không có Supabase Hosted migration, DDL, DML, ACL, RLS hoặc Auth setting write.
- Không có credential/token trong report.
- Không full pgTAP run.
- Browser Permission E2E 18/18 PASS là user-reported evidence 25/12, phạm vi session và read permission.
- Invitation/email, account deletion và notification mutation browser journeys chưa nghiệm thu.
- Vercel production, SMTP sender, CSP/HSTS, backups/restore và observability chưa xác minh.

## 9. Follow-up

1. Chạy CI mới bao gồm build và smoke.
2. Review 31 authenticated SECURITY DEFINER functions theo từng nhóm, kèm caller/test evidence.
3. Thử invitation, notifications và account deletion trên môi trường/tài khoản được phê duyệt.
4. Review Leaked Password Protection sau khi xác nhận plan/setting impact.
5. Quan sát workload trước khi thay đổi index.
6. Không áp dụng thay đổi Hosted nếu chưa có phê duyệt rõ ràng.
