# Test Plan — OBSIDIAN NETWORK

## 1. Nguyên tắc và môi trường

- Người dùng hiện chỉ sử dụng **Supabase Hosted**; không yêu cầu cài Docker hoặc chạy Supabase Local.
- Phân biệt static/source tests, Node tests, SQL/pgTAP suites, read-only Hosted catalog checks và browser E2E. Có file test trong repository không có nghĩa test đã chạy.
- Không chạy destructive SQL, migration apply, reset, truncate hoặc data write Hosted nếu chưa được người dùng cho phép rõ ràng.
- Với mỗi QA run, ghi PASS/FAIL/SKIPPED/NOT RUN, output/exit code và môi trường; không quy đổi SKIPPED thành PASS.

## 2. QA ứng dụng

Chạy trên working tree local hiện hành:

1. `npm test`
2. `npm run typecheck`
3. `npm run lint`
4. `npm run build`
5. `npm run test:smoke`

Khi đổi dependency, chạy thêm clean install phù hợp và `npm audit`; kiểm tra `npm ls` để nhận diện peer dependency invalid. Không dùng `--force`/`--legacy-peer-deps` để che xung đột.

## 3. Permission Matrix / database regression

Các SQL/pgTAP source hiện có gồm:

- `supabase/tests/workspace_core.test.sql`
- `supabase/tests/workspace_invitations.test.sql`
- `supabase/tests/workspace_notifications.test.sql`
- `supabase/tests/platform_admin_rls.sql`
- `supabase/tests/security_definer_access.test.sql`
- `supabase/tests/admin_system_notification_audit_atomic.test.sql`
- `supabase/tests/account_deletion_finalization.test.sql`
- `supabase/tests/foreign_key_supporting_indexes.test.sql`
- Các Auth/profile RLS và backfill suites trong `supabase/tests/`.

Coverage cần duy trì:

- Guest/anon không truy cập dữ liệu private hoặc RPC đặc quyền.
- Owner có quyền quản trị đúng Workspace sở hữu; không truy cập mutation của Workspace khác.
- Member/Viewer không thực hiện thao tác dành riêng Owner hoặc leo thang role.
- Một Workspace có đúng một Owner; transfer atomic; không xóa Owner cuối.
- Gỡ thành viên chỉ xóa membership của đúng Workspace, không xóa Auth user/profile hoặc membership nơi khác.
- Invitation chỉ cấp Member/Viewer, email chuẩn hóa và xác minh khớp; token chỉ lưu hash; 7 ngày; revoke/resend/expiry/replay/wrong-email/unverified đều được kiểm tra.
- Platform Admin đọc private Workspace content theo read policy; không dùng quyền đó để gọi Workspace-owner mutation RPC. Admin archive/restore là trusted action riêng có audit.
- User/Admin sessions và cookies tách biệt; tài khoản thường bị chặn khỏi Admin Portal, Platform Admin bị chặn khỏi User Portal theo guard hiện hành.
- Notification chỉ recipient đọc inbox/read state/preferences; Platform Admin không đọc dữ liệu riêng của người khác; system notification create/delete ghi audit atomic.
- SECURITY DEFINER có empty `search_path`, không cho `PUBLIC`/`anon` execute; authenticated RPC phải có actor/scope check; server-only RPC chỉ cấp cho role cần thiết.
- RLS no-policy tables phải được kiểm tra cùng table ACL và server-side access path; không thêm policy rộng chỉ để tắt Advisor warning.

`tests/rbac-regression-coverage.test.mjs` là guard Node-level mới: kiểm tra migration/test assets cốt lõi còn tồn tại và hợp đồng bảo mật trọng yếu không bị bỏ khỏi source. Đây là static regression guard, không phải thực thi PostgreSQL.

## 4. Account deletion — kiểm thử theo source thực tế

- User đã đăng nhập chỉ tạo/xem request của chính mình.
- Token ngẫu nhiên; chỉ lưu SHA-256 hash; hết hạn 30 phút; resend cooldown 2 phút.
- GET `/confirm-deletion` không mutate/xóa tài khoản.
- POST yêu cầu người dùng chủ động xác nhận; token dùng một lần.
- Auth deletion thất bại do Workspace membership/Platform Admin: request không được finalize; trạng thái xác nhận được phục hồi theo code.
- Sau Auth deletion thành công, FK đặt `user_id = NULL`; `complete_account_deletion_request(uuid)` chỉ cho `service_role` chạy, kiểm tra trạng thái và idempotence, xóa token hash/expiry.
- Nếu finalization không xác nhận được sau Auth deletion, UI phân biệt `ok-untracked`; không báo sai Auth deletion thất bại.
- Không có Admin review/approve/reject queue trong source hiện tại. Không kiểm thử hoặc ghi tài liệu theo workflow này.
- Không xóa tài khoản thật để QA. Chỉ dùng tài khoản/fixture riêng trong môi trường kiểm thử có thể kiểm soát và có phê duyệt.

Retention/legal hold/anonymization dài hạn là policy riêng còn cần product/legal decision; không giả định đã hoàn tất.

## 5. Hosted read-only verification

Có thể thực hiện khi cần và ghi rõ thời điểm/project:

- Project status/version và migration history.
- Catalog functions: `prosecdef`, `proconfig`, owner, EXECUTE grants theo `anon`, `authenticated`, `service_role`, `PUBLIC`.
- RLS enabled, policies, table ACL, foreign keys, indexes và schema exposure.
- Supabase Security/Performance/Health issues; phân biệt cảnh báo với vulnerability.

Không sử dụng truy vấn chỉ đọc để gọi một function có side effect. Không chạy SQL write trong Hosted nếu chưa có phê duyệt rõ ràng.

## 6. Browser / UI acceptance còn cần thực hiện

- Hai portal: đăng nhập/đăng xuất, refresh, cookie isolation, role-denied redirect.
- Auth: register, verify, login/logout, forgot/reset password và email confirmation thực tế.
- Workspace: Owner/Member/Viewer, cross-Workspace isolation, owner transfer, archive/restore.
- Invitation: email identity, expiry, wrong-email, replay, revoke/resend.
- Notifications: recipient privacy, pagination/filter/read/preferences, system broadcast/direct-send/delete.
- Account deletion: GET read-only, POST explicit consent, email thật trong môi trường thử, Auth failure và finalization reconciliation.
- Desktop/tablet/mobile 320px trở lên; Vietnamese long strings, long email/name, overflow, loading/empty/error/unauthorized/404, keyboard/focus/contrast.

Tại checkpoint 25/12/2026, authenticated browser E2E và production user journey chưa được nghiệm thu đầy đủ.
