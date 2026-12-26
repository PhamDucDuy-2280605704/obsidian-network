# OBSIDIAN NETWORK — Security Review

- **Review date:** 26/12/2026 (cập nhật read-only sau release docs sync)
- **Repository baseline gốc:** `d048a0dc49d15d10944eaf0110ef908f8fb32cc5`
- **Repository checkpoint hiện tại:** `97fd845ba0072b4a4dc256b906ed9c29673a4886`
- **Supabase project:** `bgmyndhwlkglqrvfunsx` / PostgreSQL 17.12 / region `ap-southeast-2`
- **Organization plan:** Free
- **Method:** GitHub source inspection và Supabase Hosted catalog/issue checks chỉ đọc. Không có DB write hoặc Auth setting change.

## 1. Project, migrations và RLS

- Project status: `ACTIVE_HEALTHY`.
- 12 migration versions có trong Hosted migration history ở checkpoint 26/12.
- Schema `public`: 16 bảng; 16/16 bật RLS.
- Sáu bảng RLS-enabled/no-policy được kiểm tra riêng về direct table grants (xem mục 4).

Migration history không chứng minh mọi role/session branch hoặc browser workflow đã được nghiệm thu.

## 2. SECURITY DEFINER và EXECUTE

Read-only catalog aggregate trên 36 public `SECURITY DEFINER` functions:

| Chỉ số | Kết quả |
|---|---:|
| Public SECURITY DEFINER functions | 36 |
| Empty `search_path` | 36/36 |
| `anon` EXECUTE | 0 |
| `PUBLIC` EXECUTE | 0 |
| `authenticated` EXECUTE | 31 |
| `service_role`-only EXECUTE | 4 |
| Không có EXECUTE cho client/service_role trong nhóm đếm | 1 |

Bốn server-only RPC đã được ghi nhận trong review trước:
- `admin_create_system_notification(uuid,text,text,uuid)`
- `admin_delete_system_notification(uuid,uuid)`
- `complete_account_deletion_request(uuid)`
- `record_workspace_invitation_delivery(uuid,text,text)`

31 authenticated-callable `SECURITY DEFINER` functions vẫn là warning Advisor cần quản lý theo từng function. Catalog query hiện tại xác nhận chúng không cho `anon` hoặc `PUBLIC` thực thi và đều đặt `search_path = ''`. Một số guard/body được kiểm tra trực tiếp:

- `private.is_platform_admin()` yêu cầu `auth.uid()` khác NULL và user tồn tại trong `public.platform_admins`.
- `private.require_platform_admin()` gọi helper trên và raise `42501` nếu không phải Platform Admin.
- Các `admin_list_*` RPC đã kiểm tra gọi `private.require_platform_admin()`.
- Các Admin mutation/overview được mở kiểm tra trực tiếp dùng `auth.uid()` và `private.is_platform_admin()` hoặc helper tương đương.
- `list_my_system_notifications` chỉ trả broadcast (`target_user_id IS NULL`) hoặc notification target đúng `auth.uid()`; `mark_my_system_notification_read` chỉ ghi read marker của chính `auth.uid()` trên notification người đó được phép thấy.
- `accept_workspace_invitation` yêu cầu user đã xác thực email và email khớp invitation; token hash, trạng thái pending, expiry và Workspace status được kiểm tra trước khi thêm membership.

Đây là catalog ACL review và spot-check body ở các đường quan trọng, **không phải kết luận đã audit ngữ nghĩa toàn bộ 31 function**. Không bulk-REVOKE `authenticated` hoặc chuyển `SECURITY INVOKER` máy móc vì các RPC này là application entry points; một thay đổi rộng có thể làm hỏng nghiệp vụ. Cần review phần còn lại theo caller/Workspace scope và test regression trước mọi thay đổi ACL.

## 3. Server-only RPCs

Các RPC mutation nhạy cảm dùng service role, pinned empty `search_path` và kiểm tra actor/target ở phía server/database. ACL snapshot ghi nhận 4 server-only functions được liệt kê trên. Không đưa service role key vào client và không mở EXECUTE cho `anon`, `authenticated` hoặc `PUBLIC`.

## 4. RLS-enabled tables without direct policies

Sáu bảng:
- `account_deletion_confirmations`
- `platform_admin_access_logs`
- `platform_admin_action_logs`
- `platform_admins`
- `system_settings`
- `workspace_invitations`

Cả sáu bật RLS và có policy count bằng 0. Catalog ACL kiểm tra riêng xác nhận `anon` và `authenticated` đều không có quyền SELECT/INSERT/UPDATE/DELETE trực tiếp trên cả sáu bảng. Đây là server/RPC-managed tables theo thiết kế hiện tại.

Không thêm policy rộng chỉ để xóa Advisor finding. Nếu direct client access được yêu cầu trong tương lai, phải thiết kế policy, grants, threat model và tests riêng.

## 5. Các vấn đề Advisor cần theo dõi

| Finding | Count/status | Hướng xử lý |
|---|---:|---|
| Leaked Password Protection disabled | 1 warning | Organization hiện là Free; Supabase công bố tính năng HaveIBeenPwned từ Pro trở lên. Chưa nâng cấp hoặc đổi Auth config. |
| Authenticated SECURITY DEFINER | 31 | Catalog ACL/empty search_path đã kiểm tra; cần tiếp tục review từng function, không bulk revoke. |
| RLS enabled/no policy | 6 info | Direct grants `anon`/`authenticated` đều false; không thêm policy rộng. |
| Unused indexes | 6 info | Theo dõi workload/query plans; không drop từ một snapshot. |

Supabase Docs: <https://supabase.com/docs/guides/auth/password-security>.

Advisor là cảnh báo và gợi ý; không tự nó chứng minh exploitable vulnerability hoặc index vô ích lâu dài. Leaked Password Protection vẫn disabled; giá trị minimum password length và character requirements hiện tại chưa được đọc lại trong checkpoint này.

## 6. Source controls và business logic đã kiểm tra

- `src/proxy.ts`: User/Admin route handling, session cookies tách biệt, fail-closed khi Auth config/role check lỗi.
- `src/lib/auth/portal-route-guards.ts`: API guards xác thực đúng portal và kiểm tra Platform Admin.
- `src/lib/supabase/service.ts`: server-only service role client.
- `src/app/admin/actions.ts`: Admin identity/server-side check, confirmation strings, audit events và privileged actions.
- `src/app/admin/notifications/actions.ts`: recipient validation và atomic create RPC.
- Workspace actions gọi RPC với server-authenticated user; SQL/RPC là nơi enforce Owner/Workspace scope.
- Notification inbox/preferences và system notification recipient scoping được duy trì riêng.

Static source review không thay dynamic authorization test cho mọi nhánh.

## 7. CI evidence hiện tại

- GitHub Actions Quality run `51957807857` trên commit `97fd845ba0072b4a4dc256b906ed9c29673a4886`: SUCCESS.
- Node tests: 183 tổng, 181 PASS, 0 FAIL, 2 SKIP (PostgreSQL/Supabase Local chưa được cấu hình trong workflow).
- TypeScript, ESLint, `npm audit --audit-level=high`, production build và smoke test: PASS.
- Dependency audit: 0 vulnerabilities tại run trên.
- `npm ci` có peer dependency warnings ở ESLint plugins so với ESLint 10; không làm fail workflow, nhưng nên theo dõi tương thích toolchain.

## 8. Evidence limits và side effects

- Không có Supabase Hosted migration, DDL, DML, ACL, RLS hoặc Auth setting write trong review này.
- Không có credential/token trong report.
- Không full pgTAP run; hai test PostgreSQL/Supabase Local vẫn SKIP.
- Browser Permission E2E 18/18 PASS là user-reported evidence 25/12.
- Production homepage mở trong cửa sổ ẩn danh là user-confirmed 26/12; không thay thế full business-flow acceptance.
- Invitation/email, account deletion và notification mutation browser journeys chưa nghiệm thu.
- Vercel Production deployment `dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa` ở trạng thái READY từ commit `97fd845`; public homepage đã được người dùng xác nhận. Skip link có mặt trong HTML Production của `/` và `/login`, nhưng keyboard/accessibility toàn route chưa được nghiệm thu. CSP Report-Only đã nằm trong source release; DevTools review, SMTP sender, backup/restore và observability vẫn chưa xác minh đầy đủ.

## 9. Follow-up

1. Review phần còn lại của 31 authenticated-callable SECURITY DEFINER functions theo từng nhóm/caller, kèm tests.
2. Thử invitation và system notifications bằng test accounts/inboxes riêng sau khi được duyệt.
3. Chỉ thử account deletion trên test account riêng với destructive approval.
4. Trên gói Free, dùng password minimum length/character requirements khả dụng; không giả định Leaked Password Protection đã bật.
5. Quan sát workload trước khi thay đổi index.
6. Hoàn tất responsive/accessibility, CSP/HSTS, backup/restore và observability.
7. Không áp dụng thay đổi Hosted nếu chưa có phê duyệt rõ ràng.


## 10. Accessibility và CSP Report-Only baseline trong Production

Các thay đổi sau đã được triển khai trong commit Production `97fd845ba0072b4a4dc256b906ed9c29673a4886`. GitHub Actions run `51957807857` đã PASS toàn bộ job; source regression kiểm tra skip link/target cũng PASS. Đây chưa thay thế nghiệm thu bàn phím và browser CSP DevTools trên tất cả route:

- Thêm liên kết `Bỏ qua đến nội dung chính` hiển thị khi nhận focus bàn phím.
- Gắn `id="main-content"` và `tabIndex={-1}` cho mọi phần tử `<main>` trong `src/app` và `src/components`, để skip link có đích focus thống nhất.
- Thêm `Content-Security-Policy-Report-Only`, không phải `Content-Security-Policy` enforcement. Policy ban đầu giữ inline script/style cần cho Next.js và kết nối tới Supabase project; `img-src https:` là tạm thời để không chặn ảnh/avatar/storage chưa inventory.
- Không có `report-to`/`report-uri`; CSP violations chỉ có thể quan sát trong browser DevTools, chưa được thu thập tập trung.
- Có Node source regression test kiểm tra skip link, target focus và directive Report-Only.

Các thay đổi source đã được validation local, GitHub Actions và Production deployment xác minh. Chưa có Supabase Hosted, Vercel settings, environment variables, Auth users, email hoặc dữ liệu ứng dụng nào bị thay đổi trong bundle hardening.
