# Test Plan — OBSIDIAN NETWORK

## 1. Nguyên tắc và môi trường

- Môi trường chính hiện tại là **Supabase Hosted**; không yêu cầu Docker hoặc Supabase Local.
- Phân biệt source/static tests, Node tests, SQL/pgTAP, Hosted catalog read-only checks và browser E2E.
- Có file test trong repository không có nghĩa test đã chạy.
- Không chạy destructive SQL, migration apply, reset, truncate hoặc data write Hosted nếu chưa được cho phép rõ ràng.
- Mỗi QA run phải ghi PASS/FAIL/SKIPPED/NOT RUN, output/exit code, commit, môi trường và phạm vi.
- Không quy đổi SKIPPED thành PASS.

## 2. Automated source QA

Trên đúng working tree/commit cần xác minh:

1. `npm test`
2. `npm run typecheck`
3. `npm run lint`
4. `npm audit --audit-level=high`
5. `npm run build`
6. `npm run test:smoke`
7. `git diff --check`

Clean install/lockfile consistency kiểm tra trong CI bằng `npm ci`. Không dùng `--force` hoặc `--legacy-peer-deps` để che peer dependency conflict.

## 3. Permission Matrix / database regression

Các SQL/pgTAP source trong `supabase/tests/` gồm Auth/profile RLS, Workspace core, invitations, notifications, Platform Admin, SECURITY DEFINER access, FK indexes, atomic Admin notification audit và account deletion finalization.

Coverage cần duy trì:

- Guest/anon không truy cập private data hoặc RPC đặc quyền.
- Owner chỉ thao tác Workspace thuộc mình; không có cross-Workspace mutation.
- Member/Viewer không gọi thao tác Owner-only hoặc tự nâng role.
- Một Workspace có đúng một Owner; transfer atomic; không xóa Owner cuối.
- Gỡ thành viên không xóa Auth user/profile hoặc membership ở Workspace khác.
- Invitation chỉ cấp Member/Viewer; verified email khớp; token hash; expiry/revoke/replay/wrong-email/unverified.
- Platform Admin read access không cấp quyền Owner mutation.
- User/Admin cookies và sessions tách biệt; cross-portal login bị từ chối.
- Notification inbox/read state/preferences và system notification recipient scope đúng.
- SECURITY DEFINER pin empty `search_path`; `PUBLIC`/`anon` không EXECUTE; authenticated RPC phải có actor/scope check; server-only RPC chỉ cấp cho role phù hợp.
- RLS no-policy tables phải được review cùng ACL và server-side path; không thêm policy rộng chỉ để tắt Advisor.

SQL/pgTAP phải chạy trên PostgreSQL target được phê duyệt. Hai test local opt-in hiện SKIP theo quy trình hiện tại; không cài Docker để làm xanh.

## 4. Account deletion — source behavior

- User chỉ tạo/xem request của chính mình.
- Token ngẫu nhiên; chỉ lưu SHA-256 hash; expiry 30 phút; resend cooldown 2 phút.
- GET `/confirm-deletion` không mutate/xóa tài khoản.
- POST yêu cầu user chủ động xác nhận; token dùng một lần.
- Auth deletion lỗi do Workspace membership/Platform Admin: request không finalize.
- Sau Auth deletion thành công, FK detach user và service-role-only finalizer đóng request.
- Auth deletion thành công nhưng finalizer chưa xác nhận phải hiển thị reconciliation `ok-untracked`.
- Không có Admin review/approve/reject queue trong source.
- Không xóa tài khoản thật để QA. Chỉ dùng account fixture riêng trong môi trường đã phê duyệt.

## 5. Hosted read-only verification

Có thể kiểm tra khi cần và ghi thời điểm/project:

- Project status/version và migration history.
- Function `prosecdef`, `proconfig`, owner và EXECUTE grants.
- RLS, policy count, table ACL, FK, indexes và schema exposure.
- Supabase Security/Performance/Health issues.

Không gọi function có side effect trong một truy vấn được mô tả là read-only. Không chạy SQL write nếu chưa có phê duyệt.

## 6. Browser / UI acceptance

- User/Admin: login/logout/refresh, cookie separation, denied redirects.
- Auth: register, verify, login, forgot/reset password và email thật trong môi trường test.
- Workspace: Owner/Member/Viewer, cross-Workspace isolation, ownership transfer, archive/restore.
- Invitation: send/delivery, verified identity, expiry, wrong-email, replay, revoke/resend.
- Notifications: recipient privacy, pagination/filter/read/preferences, system broadcast/direct-send/delete.
- Account deletion: GET read-only, POST consent, email token, Auth failure, finalization reconciliation.
- Desktop/tablet/mobile; long Vietnamese text, long email/name, overflow, loading/empty/error/unauthorized/404; keyboard/focus/contrast.

Kế hoạch test chi tiết ở `docs/QA-ACCEPTANCE-PLAN-2026-12-26.md`.
