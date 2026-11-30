# Business Flows

## Auth

Đăng ký → xác minh email → tạo profile idempotent qua trigger/backfill → login/session SSR → logout. Forgot-password dùng phản hồi chung không tiết lộ email có tồn tại. Reset token do Supabase Auth quản lý. Các form hiện gọi Supabase Auth methods thực; hai migration Auth và các kiểm thử Local được ghi nhận trong `docs/QA-REPORT.md`. Không dùng user metadata làm nguồn phân quyền.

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

## Notifications

Tạo sau business transaction commit. Recipient chỉ đọc notification của mình. Mark read chỉ cập nhật `read_at`. Preferences không được tắt cảnh báo security-critical trừ khi policy cho phép.

## Account deletion request

1. User đã xác thực gửi yêu cầu xóa tài khoản của chính mình; server tạo request ở trạng thái `requested`. Submit chỉ ghi nhận yêu cầu, không xóa tài khoản, Workspace hoặc membership. Session có tiếp tục hoạt động hay bị hạn chế trong thời gian review là policy cần chốt riêng; không mặc định hành vi này.
2. User chỉ xem được request của mình và trạng thái xử lý; không đọc reviewer note nội bộ nếu policy không cho phép.
3. Platform Admin tiếp nhận và chuyển `under_review`; các quyết định approve/reject/fulfil phải qua server authorization, validate state transition và ghi audit.
4. Trước approve/fulfil, kiểm tra Workspace requester đang là Owner. Phải chuyển Owner hợp lệ trước khi tài khoản bị xoá/ẩn danh; không được tạo Workspace không còn Owner. Nếu requester là Platform Admin cuối cùng, phải thiết lập Platform Admin thay thế hợp lệ trước khi fulfil. Rà soát membership, invitation đang mở, lịch sử notification, audit/security records, nghĩa vụ retention và legal hold.
5. `approved` không có nghĩa là đã xóa. Chỉ đánh dấu `fulfilled` sau khi quy trình xử lý dữ liệu đã hoàn tất theo retention/deletion policy được phê duyệt. Không xóa audit/security trail bắt buộc; dữ liệu định danh cần được xử lý theo policy riêng.
6. Request bị từ chối giữ trạng thái và quyết định audit; lý do phải tránh lưu dữ liệu cá nhân không cần thiết.

Thời hạn review, quyền rút request, cơ chế khiếu nại, session policy trong thời gian chờ, quy tắc anonymize/delete, xử lý backup và trường hợp account bị khóa chưa được quyết định; không tự đưa vào implementation như policy đã chốt.

## Admin

Mỗi request xác thực Platform Admin phía server. Hành động phá hủy cần xác nhận/lý do. Bảo vệ Platform Admin cuối cùng. Platform Admin được đọc toàn bộ nội dung riêng tư thuộc mọi Workspace theo policy cấp nền tảng; quyền này chỉ đọc. Hành động thay đổi dữ liệu vẫn phải qua authorization riêng và không được suy diễn từ quyền đọc. Queue account deletion chỉ hiển thị dữ liệu tối thiểu cần để review; mọi quyết định được audit.
