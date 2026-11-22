# Test Plan

## QA ứng dụng

Bắt buộc ghi PASS/FAIL/NOT RUN và bằng chứng cho: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:smoke`, `npm audit`. Chạy lại sau mọi thay đổi source/dependency. Kiểm tra `npm ls` cho peer dependency tree; không bỏ qua invalid peer dependency chỉ vì lint pass.

## Database/RLS

- Migration trên Supabase Local sạch.
- Kiểm tra FK, unique, check, index, triggers, functions, grants, policies.
- Kiểm tra anon, authenticated, Owner/Admin/Member/Viewer, Platform Admin.
- Hai Workspace và nhiều user; cross-workspace read/write phải bị chặn.
- Viewer write bị chặn; member role escalation bị chặn.
- Mỗi Workspace có một Owner; thử concurrent transfer, remove, role downgrade và deactivate.
- Platform Admin không đọc private Workspace content mặc định.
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

- Tạo tối thiểu hai Workspace A/B và các user có vai trò Owner, Admin, Member, Viewer; kiểm tra Owner chỉ mời/gỡ trong Workspace mình sở hữu.
- Owner A gỡ user có membership ở A và B: chỉ hàng `(A, user)` bị xóa; hàng `(B, user)`, `auth.users` và `profiles` vẫn tồn tại.
- Owner A gửi request với `workspace_id` của B hoặc target membership thuộc B: server và RLS phải deny, không thay đổi dữ liệu.
- Admin/Member/Viewer không được gỡ membership; Admin chỉ được mời theo policy đã duyệt.
- Không thể gỡ Owner hoặc Owner cuối; phải chuyển quyền atomic trước.
- Invitation chưa accept không tạo membership; expired/revoked/wrong-email/replay vẫn bị từ chối.
<!-- OBSIDIAN OWNER MEMBERSHIP TESTS END -->

## UI

Desktop/tablet/mobile 320px; Vietnamese long strings, long email/name; keyboard/focus/contrast; loading/empty/error/unauthorized/404; no dead links or fake actions. Rà soát trạng thái archive và account deletion để tránh nút gây hiểu nhầm rằng thao tác đã hoàn tất.

## An toàn môi trường

Chỉ dùng Supabase Local; kiểm tra project target trước lệnh ghi/reset. Không chạy test/reset trên Remote/Production.
