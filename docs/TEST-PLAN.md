# Test Plan

## QA ứng dụng

Bắt buộc ghi PASS/FAIL/NOT RUN và bằng chứng cho: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:smoke`, `npm audit`. Chạy lại sau mọi thay đổi source/dependency. Kiểm tra `npm ls` cho peer dependency tree; không bỏ qua invalid peer dependency chỉ vì lint pass.

## Database/RLS

- Migration trên Supabase Local sạch.
- Kiểm tra FK, unique, check, index, triggers, functions, grants, policies.
- Kiểm tra anon, authenticated, Owner/Member/Viewer, Platform Admin.
- Hai Workspace và nhiều user; cross-workspace read/write phải bị chặn.
- Viewer write bị chặn; member role escalation bị chặn.
- Mỗi Workspace có một Owner; thử concurrent transfer, remove, role downgrade và deactivate.
- Platform Admin đọc được private Workspace content trên mọi Workspace, kể cả không có membership; kiểm tra SELECT-only và không có quyền mutation.
- Invitation hết hạn đúng 7 ngày; expired/revoked/wrong-email/replay/concurrent accept bị từ chối.
- Archived Workspace không nhận invitation/ordinary writes; dữ liệu vẫn tồn tại và restore chỉ đúng quyền.
- Notification chỉ recipient đọc được.
- Audit/security logs không thể update/delete từ client.
- Account deletion: user chỉ tạo/xem request của mình; client không sửa status/reviewer/fulfilled; chỉ Platform Admin review; state transition atomic; không fulfil khi requester còn là Owner hoặc Platform Admin cuối cùng; request submit không xóa dữ liệu; session policy trong thời gian chờ; retention/legal-hold path được kiểm thử.
- Last Platform Admin invariant.

## Auth/Workspace

Register/verify/login/logout/reset; unverified/disabled; bootstrap missing/wrong/reused/race; invitation duplicate/7-day expiry/revoke/wrong-email/replay/concurrent accept; create workspace atomic; archive/restore; role change; ownership transfer; account deletion requested/reviewed/rejected/approved/fulfilled và account có Workspace ownership.

<!-- OBSIDIAN OWNER MEMBERSHIP TESTS START -->
### Owner-scoped member management

- Tạo tối thiểu hai Workspace A/B và các user có vai trò Owner, Member, Viewer; kiểm tra Owner chỉ mời/gỡ trong Workspace mình sở hữu.
- Owner A gỡ user có membership ở A và B: chỉ hàng `(A, user)` bị xóa; hàng `(B, user)`, `auth.users` và `profiles` vẫn tồn tại.
- Owner A gửi request với `workspace_id` của B hoặc target membership thuộc B: server và RLS phải deny, không thay đổi dữ liệu.
- Chỉ Owner được quản trị Workspace; Member/Viewer không có quyền mutation. Không tồn tại Workspace Admin role.
- Không thể gỡ Owner hoặc Owner cuối; phải chuyển quyền atomic trước.
- Invitation chưa accept không tạo membership; expired/revoked/wrong-email/replay vẫn bị từ chối.
<!-- OBSIDIAN OWNER MEMBERSHIP TESTS END -->

## UI

Desktop/tablet/mobile 320px; Vietnamese long strings, long email/name; keyboard/focus/contrast; loading/empty/error/unauthorized/404; no dead links or fake actions. Rà soát trạng thái archive và account deletion để tránh nút gây hiểu nhầm rằng thao tác đã hoàn tất.

## An toàn môi trường

Chỉ dùng Supabase Local; kiểm tra project target trước lệnh ghi/reset. Không chạy test/reset trên Remote/Production.

<!-- OBSIDIAN MODULE 2 AUTH TESTS START -->

## Module 2 Auth acceptance tests

- Static tests xác minh browser/server SSR clients, Proxy `getClaims`, PKCE callback, redirect allowlist, không role metadata và không dùng service key.
- `npm test`: chạy kiểm tra cấu trúc Auth và test Module 1 hiện có.
- `npm run test:smoke`: kiểm tra public Auth routes, account setup state hoặc redirect login khi chưa có session.
- Supabase Local: đăng ký email mới; xác minh qua Mailpit; đăng nhập sai/đúng; logout; yêu cầu reset; mở link reset; đặt mật khẩu mới; thử link cũ/hết hạn.
- pgTAP `supabase/tests/auth_rls.test.sql`: phải chạy sau migration trên Local; xác minh user A không đọc/sửa profile hoặc deletion request của user B, không tự fulfil request.
- Không test hoặc reset Supabase Remote/Production.
<!-- OBSIDIAN MODULE 2 AUTH TESTS END -->

## Module 4 acceptance scope

- 4A core + 4B invitations được apply trên Supabase Local theo timestamp do CLI tạo; không chạy `db reset`.
- Workspace switcher, list tabs (all/active/archived), search theo tab, create, detail, settings, member role change/remove, Owner transfer, archive/restore.
- Invitation: create Member/Viewer, normalized email, raw token không ghi DB, token hash, expiry 7 ngày, delivery queued/sent/failed, revoke, resend token rotation, verified matching-email accept, replay/wrong-email/unverified reject.
- Concurrent accept với archive/revoke: lock order phải nhất quán Workspace → Invitation; xác minh DB row locking trong Local QA nếu công cụ test concurrency được bổ sung.
- Local email được capture trên Mailpit, không gửi outbound. Production Resend yêu cầu secret/server env và verified sender/domain, chưa test production.
- `sent` chỉ là provider accepted, không phải bảo đảm inbox delivery.


## Module 5 — In-app Notifications

- Verify audit insert creates the event and recipient inbox rows in the same transaction; rollback on trigger failure.
- Verify invite received/revoked/accepted routing; no synthetic recipient for unregistered invite email; actor does not receive self-notifications.
- Verify member removed/role changed/owner transferred and archive/restore access notices are mandatory despite ordinary preferences.
- Verify user can list only own notifications, stable cursor paging, category/read-state filters, unread count, mark-one and mark-all.
- Verify user cannot mark another recipient's notification read or read another user's preferences.
- Verify Platform Admin can SELECT every Workspace/member/audit/invitation projection/event content without membership, but cannot mutate Workspace or read another user's inbox/read state/preferences.
- Verify no service-role or anon direct access; verify no token hash in invitation projection; verify no realtime/push/email campaign side effects.
