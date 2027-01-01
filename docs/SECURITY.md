# Security & Threat Model — OBSIDIAN NETWORK

## Nguyên tắc bảo mật

- Server-side AuthN/AuthZ là nguồn quyết định quyền; RLS, constraints, triggers và RPC bảo vệ database.
- Không dùng `user_metadata` hoặc role do browser gửi để quyết định authorization.
- Platform Admin tách khỏi Workspace roles `owner`, `member`, `viewer`.
- User Portal và Admin Portal có cookie/session riêng.
- Không đưa service-role key vào client, `NEXT_PUBLIC_*`, ZIP chia sẻ, logs hoặc tài liệu.
- Invitation token chỉ lưu SHA-256 hash, mặc định hết hạn 7 ngày, accept một lần và phải khớp email đã xác minh.
- Archive giữ dữ liệu; không physical-delete Workspace trong release hiện tại.
- Account Deletion là email confirmation có token một lần 30 phút và resend cooldown 2 phút. GET chỉ render; POST tường minh mới gọi Auth Admin delete. Không có Admin approve/reject queue trong source hiện tại.
- System notification inbox/read markers/preferences thuộc recipient. Admin service RPC tạo/xóa notification phải ghi audit atomic.
- Không ghi password, token, cookie, SMTP credentials hoặc secret vào audit/log.

## Threat model

| Rủi ro | Kiểm soát bắt buộc | Kiểm thử |
|---|---|---|
| Client giả role / privilege escalation | Server authorization + RLS; không tin metadata do client sửa | Negative tests cho từng role mutation |
| Cross-Workspace IDOR | Membership, actor và target cùng `workspace_id` | Hai Workspace độc lập; cross-read/write bị deny |
| Owner A thao tác Workspace B | Owner check trong server/RPC theo đúng Workspace | Request giả mạo B bị deny; membership/Auth/Profile không đổi |
| Cross-Workspace Project/Task IDOR | Composite FK `(project_id, workspace_id)`; mọi Project/Task RPC kiểm tra membership và cùng tenant; RLS giới hạn SELECT | Test Owner A truy cập Project/Task B, tạo Task vào Project B và đọc board ngoài Workspace |
| Viewer mutation hoặc assignee trái phép | Chỉ Owner/Member được ghi và làm assignee; composite FK + role-change trigger bỏ assignee khi chuyển Viewer/gỡ member | Negative pgTAP cho Viewer; kiểm tra assignee cleanup |
| Project/Workspace archive bị bypass | RPC khóa row/status và chặn Task writes khi Project/Workspace không active; archive Task chỉ soft-delete | Negative tests với archived Project/Workspace và restore |
| Invitation replay/theft | Random token, chỉ lưu hash, expiry, revoke, email match, one-time accept | Wrong-email, unverified, expired, revoked, replay, resend rotation |
| Invitation báo gửi thành công giả | Chỉ ghi `sent` sau provider result; safe retry/idempotency | Provider failure/timeout/retry |
| Nhiều Owner hoặc không có Owner | Transaction/row lock, unique/deferred constraints | Concurrent transfer/remove/role change |
| Archive bị bypass | Server + RLS/RPC chặn ordinary writes/invitations | Direct API/database negative tests |
| Xóa Owner/Platform Admin cuối | Invariant cuối cùng; chuyển Owner trước khi xóa account | Last-owner/last-admin negative tests |
| Account deletion giả mạo | Request gắn với `auth.uid()`, token hash one-use, explicit POST | Spoof ID, cross-user read, wrong/expired/replay token |
| Account deletion concurrency | Atomic state transition và service-role finalizer | Concurrent/retry/idempotency tests |
| Admin privacy overreach | Đọc và mutation là hai capability độc lập, audit | Non-admin/admin scope tests |
| Session/cache mix-up | Cookie tách portal, identity-scoped SSR/cache | User/Admin switch và logout isolation |
| SQL injection | Parameterized queries, schema validation | Injection probes |
| Audit tampering / secret logging | Trusted append path, redaction, client write denied | Direct mutation denied và log scan |

Rate limiting, retention/anonymization, backup erasure và legal hold cần quyết định hạ tầng/chính sách riêng; không giả định đã có.

## Projects & Tasks implementation boundary

`workspace_projects` và `workspace_tasks` được tạo bởi migration `20261230100000_workspace_projects_tasks.sql`; migration role-boundary `20261231120000_projects_tasks_role_boundaries.sql` cũng đã được áp dụng trên Hosted. Cả hai bảng bật RLS; `authenticated` chỉ có SELECT theo Workspace membership và không có direct table DML. Mọi thao tác ghi đi qua RPC `SECURITY DEFINER` với `search_path = ''` và grant EXECUTE tường minh. Owner quản lý Project và chi tiết Task; Member chỉ được tạo Task tiêu chuẩn tự giao cho mình và cập nhật trạng thái tiến độ của Task được giao cho chính mình; Viewer chỉ đọc. Các RPC kiểm tra actor bằng `auth.uid()` và role của membership trong đúng Workspace. Không dùng `service_role` trong User Portal actions.

## Supabase Hosted — verified read-only security review 01/01/2027

Project `bgmyndhwlkglqrvfunsx`, PostgreSQL 17.12, region `ap-southeast-2`, status `ACTIVE_HEALTHY` (organization plan: Free).

- Hosted migration history có **18/18 source migrations đã áp dụng**, mới nhất `20261231234246_projects_tasks_and_account_deletion_fk_indexes`.
- Catalog confirms **18/18 public tables have RLS enabled**; no public table grants direct `SELECT` to `anon`; no public table grants direct `INSERT`, `UPDATE` or `DELETE` to `authenticated` (0 such tables).
- There are **49 public SECURITY DEFINER functions**; **49/49 have `search_path = ''`** (49/49 ghim empty search_path); **40** are executable by `authenticated`, **0** by `anon`, **8** by `service_role`. There are **40 authenticated-callable SECURITY DEFINER functions** flagged by Advisor. Đây là thống kê ACL/search_path, không tự chứng minh logic authorization; giữ negative authorization tests theo từng RPC và Do not bulk-revoke EXECUTE.
- Các RPC quản trị tạo/xóa System Notification vẫn server-role-only; actor được xác minh qua `platform_admins`, audit và mutation nằm trong cùng transaction. Inbox/read-marker chỉ trả và ghi broadcast hoặc notification target tới `auth.uid()`.
- Sau migration index, Supabase Performance Advisor không còn finding `unindexed_foreign_keys` (unindexed foreign keys). Các FK còn lại đều có supporting index hợp lệ; FK assignee nullable được hỗ trợ bởi partial index `(workspace_id, assignee_user_id)` với predicate `assignee_user_id IS NOT NULL`.
- Performance Advisor còn 13 `unused_index` findings INFO. Một số index vừa tạo sẽ tiếp tục chưa có usage khi workload ít; không drop chỉ nhằm giảm số cảnh báo.
- Security Advisor còn 40 authenticated-callable SECURITY DEFINER WARN; đây là RPC được thiết kế cho authenticated nhưng phải giữ per-function guard và negative authorization tests. There are **6 RLS-enabled tables without policies**; đây là bảng server-managed. Catalog does not grant direct table SELECT to `anon` or direct table INSERT/UPDATE/DELETE to `authenticated`. `authenticated chỉ có SELECT` theo các luồng table đã mở; **0 bảng có browser INSERT/UPDATE/DELETE**. Không thêm policy rộng hoặc thu hồi quyền hàng loạt.
- **Leaked Password Protection disabled** là cảnh báo Auth còn lại. Tính năng Pwned Passwords/HaveIBeenPwned chỉ có từ Supabase Pro trở lên; organization hiện Free nên không thể bật ở plan này. Không tự nâng cấp plan hoặc phát sinh chi phí. Xem [Supabase Password security](https://supabase.com/docs/guides/auth/password-security).
- Các index mới chỉ thay đổi cấu trúc tối ưu truy vấn; không thay đổi rows, grants, RLS, policies, functions, triggers, Auth config hoặc secrets.

Security Advisor findings không thay thế pentest. Do not run destructive acceptance tests against real users. Account Deletion end-to-end, targeted notification hai-user isolation, authenticated browser role matrix, full CSP review và backup/restore drill vẫn cần test target/identities chuyên biệt.

Historical Hosted checkpoints bên dưới được giữ nguyên như bằng chứng có ngày; dùng mục này và `docs/DATABASE-MIGRATIONS.md` làm trạng thái mới nhất.

## Supabase Hosted — verified review 28/12/2026 (read-only catalog and Advisor)

Project `bgmyndhwlkglqrvfunsx`, PostgreSQL 17.12, region `ap-southeast-2`, status `ACTIVE_HEALTHY`.

| Kiểm tra | Kết quả đã xác minh |
|---|---:|
| Source migrations khớp Hosted migration history | 14/14 |
| Public tables / tables có RLS | 16 / 16 |
| RLS-enabled tables without policies | 6 (Advisor INFO; server-managed) |
| Tables with browser INSERT/UPDATE/DELETE grants | 0 |
| Public SECURITY DEFINER functions | 40 |
| SECURITY DEFINER có `search_path = ''` | 40/40 |
| EXECUTE cho `anon` | 0 |
| EXECUTE cho `authenticated` | 31 |
| EXECUTE cho `service_role` | 8 |

Catalog hiện có **40 public SECURITY DEFINER functions**; mọi function đều ghim empty search_path.

### System Notification read-marker ACL — verified on Hosted

- `system_notification_reads` vẫn bật RLS; authenticated chỉ có SELECT và policy giới hạn `user_id = auth.uid()`.
- Browser roles không có INSERT, UPDATE hoặc DELETE trực tiếp; không còn policy INSERT/UPDATE cũ.
- `service_role` giữ SELECT/INSERT/UPDATE/DELETE phục vụ trusted server path.
- `mark_my_system_notification_read(uuid)` tồn tại và là luồng ghi read-marker phía ứng dụng; function kiểm tra notification broadcast hoặc target đúng người dùng hiện tại.
- Hosted migration history có version `20261227063319` với tên `system_notification_read_markers_server_managed`; source filename local được căn chỉnh về cùng version trong closeout.

### Advisor findings và phạm vi

- **31 authenticated-callable SECURITY DEFINER functions** vẫn được Security Advisor đánh dấu WARN. Static catalog check xác nhận 31 function có EXECUTE cho authenticated, 0 cho anon và 40/40 pinned empty search_path. Đây không chứng minh ngữ nghĩa authorization; cần negative authorization tests cho từng RPC trước khi đóng cảnh báo.
- **6 RLS-enabled tables without policies** là Advisor INFO; catalog kiểm tra cho thấy 0 bảng có browser INSERT/UPDATE/DELETE trực tiếp. Các bảng server-managed này không được mở quyền tùy tiện.
- **Leaked Password Protection disabled** là Advisor WARN. Organization hiện ở **Free plan**; Supabase chỉ cung cấp tính năng này từ Pro trở lên nên không thể bật trên plan hiện tại. Có thể tăng minimum password length và yêu cầu độ phức tạp trong Authentication → Sign In / Providers → Email; thao tác này chưa được thay đổi.
- Performance Advisor có 6 unused-index informational findings; không drop index chỉ dựa trên một snapshot. Health Advisor: 0 findings.
- Vercel runtime error query: không có runtime errors trong cửa sổ 24 giờ được kiểm tra. Vercel Web Analytics đang tắt; chưa có field LCP/INP/CLS.

Đây là read-only catalog/Advisor/runtime review có phạm vi; không phải pentest, negative RPC suite, pgTAP hoặc authenticated acceptance toàn diện. Không có DDL, DML, grants, RLS, Auth settings hoặc dữ liệu Hosted nào được thay đổi trong closeout này; không thay đổi secrets hay deployment.

## CSP Report-Only collection

- Browser CSP reports are accepted at `POST /api/security/csp-report` through both the Reporting API and legacy `report-uri` formats. When Vercel system environment variables are exposed, Production advertises an absolute endpoint URL from `VERCEL_PROJECT_PRODUCTION_URL` (falling back to the validated `WORKSPACE_APP_URL`); Preview and local builds omit the modern report-to group and use only the legacy same-origin report-uri fallback. If the system environment variables are unavailable, modern reporting is omitted safely and the legacy fallback remains.
- The endpoint accepts only CSP/JSON report media types, streams a maximum of 16 KiB, returns no-store responses, and never calls Supabase, Auth, SMTP or application mutations.
- The Route Handler uses the Next.js default Node.js runtime. Do not export a route-segment runtime value while cacheComponents is enabled.
- Only an allow-listed, redacted summary is logged. Query strings, fragments, UUID/opaque-token path segments, source samples, referrers and user-agent fields are not retained.
- Identical reports are deduplicated and logs are capped per process. This is best-effort observability, not a distributed rate limiter, durable event store or security boundary.
- CSP remains `Report-Only`; reports do not block resources. Full route/browser review is still required before any future enforcement decision.

## Quy tắc xử lý security findings

1. Đọc function/policy/grant và caller trước khi sửa.
2. Phân biệt RPC client-callable có auth guard với server-only RPC; Không bulk-revoke (không thu hồi quyền hàng loạt) EXECUTE grants khi chưa rà soát từng function và caller.
3. Với RLS no-policy tables, xác nhận direct grants trước khi tạo policy.
4. Không drop index chỉ vì Advisor nói unused; phải xem workload/query plan.
5. Chỉ chuyển CSP Report-Only sang enforcing sau khi review đầy đủ các violation trên Auth, User, Admin, Supabase Realtime/Storage và có rollback plan.
6. Không apply migration hoặc thay đổi Supabase Hosted security settings khi chưa được phê duyệt rõ ràng.
