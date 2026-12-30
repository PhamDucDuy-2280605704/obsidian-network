# Business Flows

## Auth

Đăng ký → xác minh email → tạo profile idempotent qua trigger/backfill → login/session SSR → logout. Forgot-password dùng phản hồi chung không tiết lộ email có tồn tại. Reset token do Supabase Auth quản lý. Các form hiện gọi Supabase Auth methods thực; migrations nằm trong `supabase/migrations/`, còn kết quả kiểm thử và giới hạn acceptance được ghi tại `docs/QUALITY-AND-ACCEPTANCE.md`. Không dùng user metadata làm nguồn phân quyền.

## Tạo Workspace

User đã xác minh email gửi name/slug → server trim/validate name và normalize slug lowercase ASCII (3–48 ký tự, unique toàn hệ thống) → transaction tạo Workspace ở trạng thái `active`, membership Owner và audit event → trả DTO tối thiểu. Workspace mới có đúng một Owner ngay từ transaction tạo. Slug chỉ Owner được đổi và không dùng làm căn cứ authorization.

## Invitation

Chỉ Owner của Workspace active nhập email và role `member/viewer` → normalize và kiểm tra membership/invitation trùng → server tạo token ngẫu nhiên tối thiểu 32 bytes, chỉ lưu SHA-256 hash → đặt `expires_at = created_at + 7 days` → gửi qua provider đã cấu hình → accept kiểm tra token hash, email đã xác minh khớp, expiry/revocation/accepted state → transaction tạo membership và đánh dấu accepted → audit. Không có Workspace Admin role. Phải xử lý replay và concurrent accept. Database state không được giả làm email đã gửi thành công.

<!-- OBSIDIAN OWNER MEMBERSHIP FLOW START -->
## Quản lý thành viên theo Workspace

1. Owner mở đúng Workspace của mình và yêu cầu mời thành viên. Lời mời phải gắn với `workspace_id` đã được server xác thực; role được chọn chỉ trong tập role được phép, không cho client tự cấp Owner.
2. Việc thêm người mới đi qua invitation: tạo lời mời, lưu token hash, hết hạn sau 7 ngày; chỉ tạo `workspace_members` sau khi người nhận chấp nhận lời mời hợp lệ và email đã xác minh khớp. Không tạo membership chỉ vì Owner nhập một email.
3. Chỉ Owner được tạo/revoke/resend invitation, đổi role Member/Viewer và gỡ thành viên. Member/Viewer không có quyền quản trị. Không tạo membership chỉ bằng cách nhập email; người nhận phải accept invitation hợp lệ.
4. Khi Owner gỡ một thành viên, server xác thực actor từ session, xác thực Owner của chính `workspace_id` đó, rồi chỉ xóa membership `(workspace_id hiện tại, target_user_id)`. Client không được quyết định actor role hoặc tự đổi `workspace_id` để vượt phạm vi.
5. Gỡ membership không phải xóa tài khoản: không xóa `auth.users`, `profiles`, notification history hoặc membership của target ở Workspace khác. Người đó vẫn là thành viên của Workspace khác nếu còn membership ở đó.
6. Không cho gỡ Owner của Workspace; không cho tự xóa Owner cuối. Muốn đổi Owner phải chạy luồng chuyển quyền atomic trước.

**RLS/test invariant:** Owner của Workspace A có thể gỡ membership ở A; cùng actor bị từ chối khi cố gỡ membership ở B. Mọi thao tác phải bị từ chối nếu target row không thuộc đúng Workspace mà actor sở hữu.
<!-- OBSIDIAN OWNER MEMBERSHIP FLOW END -->

## Role / ownership

Chỉ Owner hiện tại được chuyển Owner. Dùng transaction/row locking, partial unique index và deferred constraint trigger để ngăn Workspace không có Owner hoặc có nhiều Owner. Khi transfer, Owner cũ trở thành Member theo mặc định. Không tồn tại Workspace Admin role; mọi thay đổi nhạy cảm được audit trong cùng transaction. Không thể remove/deactivate Owner cuối cùng nếu chưa chuyển quyền hợp lệ.

## Archive/restore

Owner archive Workspace. Archive giữ nguyên Workspace và dữ liệu liên quan; không tự động physical-delete/purge trong release hiện tại. Cùng transaction archive phải revoke mọi invitation đang pending; restore không làm invitation cũ sống lại. Khi archived, chặn invitation mới và ordinary business writes; giữ dữ liệu để tra cứu/restore theo policy. Owner có thể restore qua luồng có authorization và audit. Thời hạn retention của bản sao lưu/log cần policy riêng, không suy diễn từ trạng thái archive.

## Workspace Projects & Tasks

1. Owner hoặc Member của Workspace đang active tạo Project; Viewer chỉ đọc. Project luôn mang `workspace_id` của Workspace hiện tại.
2. Owner/Member tạo Task trong Project thuộc đúng Workspace, chọn trạng thái Kanban (`todo`, `in_progress`, `blocked`, `done`), ưu tiên, hạn và người phụ trách. Assignee chỉ có thể là Owner/Member đang thuộc cùng Workspace.
3. Server Actions kiểm tra User session, `expected_user_id`, UUID, dữ liệu form và trạng thái Workspace; PostgreSQL RPC kiểm tra lại `auth.uid()`, membership, Project và role trước mọi mutation.
4. Task chuyển sang `done` sẽ ghi `completed_at`; khi chuyển về trạng thái khác, timestamp được xóa. Task archive là soft archive, không xóa vật lý; Owner/Member có thể khôi phục khi Workspace và Project vẫn active.
5. Chỉ Owner archive hoặc mở lại Project. Project archived/completed và Workspace archived khóa thao tác ghi Task. Khi một Member chuyển thành Viewer hoặc bị gỡ khỏi Workspace, assignee của người đó được tự động gỡ.

**Tenant/RBAC invariants:** RLS chỉ cho đọc theo membership; direct table mutations bị thu hồi; composite foreign key khóa Task vào đúng Project/Workspace và assignee vào đúng membership; mọi RPC có empty `search_path` và grant `authenticated` tường minh. Cross-Workspace IDOR, Viewer mutation/assignment, archive bypass và role-change cleanup phải có negative/integration tests.

## Notifications

Tạo sau business transaction commit. Recipient chỉ đọc notification của mình. Mark read chỉ cập nhật `read_at`. Preferences không được tắt cảnh báo security-critical trừ khi policy cho phép.

## Account deletion request

1. User đăng nhập và gửi yêu cầu xóa cho chính tài khoản hiện tại. Server kiểm tra `expected_user_id`, email đã xác minh và ghi một row `account_deletion_requests` ở trạng thái `requested`. Submit chưa xóa tài khoản.
2. Server tạo token ngẫu nhiên, chỉ lưu SHA-256 hash, giới hạn gửi lại tối thiểu 2 phút và đặt thời hạn token 30 phút. Email được gửi đến địa chỉ lấy từ Supabase Auth, không lấy recipient từ client.
3. Mở `/confirm-deletion?token=...` bằng GET chỉ hiển thị form, không đổi trạng thái và không xóa dữ liệu. Người dùng phải chủ động POST form xác nhận.
4. POST chỉ chấp nhận token hash chưa dùng và chưa hết hạn; sau đó server gọi Supabase Auth Admin `deleteUser`. Nếu Auth deletion lỗi, trạng thái xác nhận được mở lại và UI báo thất bại.
5. Foreign key bảo vệ Workspace membership và `platform_admins` theo `ON DELETE RESTRICT`; vì vậy tài khoản vẫn thuộc Workspace hoặc còn Platform Admin sẽ không thể bị xóa bằng flow này. Người dùng phải giải quyết quan hệ đó trước.
6. Request record dùng `user_id ON DELETE SET NULL`, nên lịch sử request được giữ lại sau khi Auth user bị xóa. V5 bổ sung RPC chỉ `service_role` được gọi để xác minh Auth user đã được detach, email token đã dùng, chuyển request sang `fulfilled` và xóa token hash/expiry. Nếu bước finalization lỗi sau khi Auth đã xóa thành công, UI báo `ok-untracked` để không nói sai rằng xóa thất bại. Đây là Local source/migration cho tới khi được kiểm thử và áp dụng riêng. Hiện chưa có Admin review/approve/fulfil queue; các status review trong CHECK constraint không chứng minh UI hoặc quy trình đó đã được triển khai.

**Security invariants:** token thô không lưu database/log; GET không gây side effect; token hết hạn sau 30 phút và chỉ xác nhận một lần; actor và email lấy từ Auth session; lỗi Auth deletion không được báo thành công. Retention và trạng thái cuối của request record cần được quyết định riêng trước khi xây Admin review workflow.
## Admin

Mỗi request xác thực Platform Admin phía server. Hành động phá hủy cần xác nhận/lý do. Bảo vệ Platform Admin cuối cùng. Platform Admin được đọc toàn bộ nội dung riêng tư thuộc mọi Workspace theo policy cấp nền tảng; quyền này chỉ đọc. Hành động thay đổi dữ liệu vẫn phải qua authorization riêng và không được suy diễn từ quyền đọc. Hiện chưa có Admin review queue cho account deletion trong source; không coi các status review trong database là tính năng đã triển khai. Nếu xây dựng queue sau này, chỉ hiển thị dữ liệu tối thiểu và audit mọi quyết định.
