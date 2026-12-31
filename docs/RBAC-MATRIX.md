# Ma trận phân quyền — OBSIDIAN NETWORK

Platform Admin và Workspace role là hai hệ quyền độc lập. `User` là tài khoản đã xác thực ở User Portal; đây không phải Workspace role. Workspace chỉ có ba role: `Owner`, `Member`, `Viewer`.

## Ma trận quyền

| Hành động | Guest | User không thuộc Workspace | Owner | Member | Viewer | Platform Admin |
|---|---:|---:|---:|---:|---:|---:|
| Xem public pages | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Truy cập User Portal và tài khoản cá nhân | — | ✓ | ✓ | ✓ | ✓ | — (dùng Admin Portal riêng) |
| Truy cập Admin Portal | — | — | — | — | — | ✓ |
| Đọc Workspace/content theo membership | — | — | ✓ | ✓ | ✓ | ✓, read-only toàn nền tảng |
| Đọc Projects & Tasks qua Workspace module | — | — | ✓ | ✓ | ✓ | — (chưa có Admin read projection cho module này) |
| Tạo Project / sửa thiết lập Project | — | — | ✓ | — | — | — |
| Hoàn thành / mở lại / lưu trữ Project (chỉ khi mọi Task đang mở đã xong mới được hoàn thành) | — | — | ✓ | — | — | — |
| Tạo Task | — | — | ✓ | ✓ (tự giao cho mình) | — | — |
| Sửa tiêu đề, mô tả, người phụ trách, ưu tiên và hạn Task | — | — | ✓ | — | — | — |
| Cập nhật trạng thái Task | — | — | ✓ (mọi Task) | ✓ (chỉ Task được giao cho mình) | — | — |
| Lưu trữ / khôi phục Task (soft archive) | — | — | ✓ | — | — | — |
| Đọc Workspace không thuộc mình | — | — | — | — | — | ✓, read-only |
| Sửa name/description/slug Workspace qua User Portal | — | — | ✓ | — | — | — |
| Xem danh sách thành viên theo Workspace | — | — | ✓ | ✓ | ✓ | ✓, read-only |
| Mời Member/Viewer | — | — | ✓ | — | — | — |
| Revoke/resend invitation | — | — | ✓ | — | — | — |
| Đọc metadata invitation | — | — | ✓ | — | — | ✓, read-only; email được che ở Admin projection; không có token hash |
| Gỡ thành viên khỏi Workspace hiện tại | — | — | ✓ | — | — | — |
| Gỡ thành viên khỏi Workspace khác | — | — | — | — | — | — |
| Đổi role Member/Viewer | — | — | ✓ | — | — | — |
| Chuyển Owner | — | — | ✓ | — | — | — |
| Archive/restore bằng Workspace Owner flow | — | — | ✓ | — | — | — |
| Archive/restore từ Admin Portal (trusted Admin action) | — | — | — | — | — | ✓, có authorization/audit riêng |
| Đọc inbox notification của chính mình | — | ✓ | ✓ | ✓ | ✓ | ✓, trong Admin Portal nếu được hỗ trợ |
| Đọc inbox/read state/preferences của người khác | — | — | — | — | — | — |
| Đọc Workspace notification event content toàn nền tảng | — | — | — | — | — | ✓, read-only |
| Quản trị user/system notifications/settings ở cấp nền tảng | — | — | — | — | — | ✓ |
| Cấp/thu hồi Platform Admin | — | — | — | — | — | ✓, bảo vệ Admin cuối |
| Xem Admin action/access/audit logs | — | — | — | — | — | ✓ |
| Gửi self-service account deletion request từ User Portal | — | ✓ | ✓ | ✓ | ✓ | — (Admin session riêng; không đi vào User Portal) |
| Admin review/approve/reject account deletion request | — | — | — | — | — | — (không có review queue trong source) |

**Lưu ý về Projects & Tasks:** Owner trong bảng này là Workspace Owner, đồng thời là người điều phối Project; không tồn tại một role Project Owner tách biệt. Member là người thực hiện: được tự tạo Task tiêu chuẩn cho mình và cập nhật trạng thái Task được giao, nhưng không được sửa chi tiết hoặc phân công người khác. Viewer chỉ xem. `done` là Hoàn thành và vẫn hiện trên bảng; `archived_at` là Lưu trữ, đưa Task khỏi bảng chính và chỉ Owner khôi phục được. Project chỉ được hoàn thành khi mọi Task chưa lưu trữ đã `done`.

**Trạng thái triển khai Projects & Tasks:** ma trận quyền mới là target được thực thi bởi migration `20261231120000_projects_tasks_role_boundaries.sql`; migration này hiện pending Hosted. Không đưa giao diện/Server Actions v5 lên Production trước khi migration được review, áp dụng và xác minh ACL/RPC.

**Lưu ý về Platform Admin:** quyền đọc Workspace toàn nền tảng không biến Platform Admin thành Owner. Các thao tác như archive/restore từ Admin Portal là hành động cấp nền tảng riêng, được kiểm tra trong trusted Admin path và audit; không được gọi các RPC mutation thông thường của Workspace thay cho Owner. Projects & Tasks hiện đi qua Workspace membership route/RPC; không có Admin read projection riêng cho hai bảng mới.

## Phạm vi quản lý thành viên

- Owner chỉ quản trị membership/invitation trong Workspace mình sở hữu; database kiểm tra lại đúng `workspace_id`.
- Invitation chỉ được cấp `member` hoặc `viewer`; token chỉ lưu SHA-256 hash, hết hạn sau 7 ngày, chỉ chấp nhận một lần khi email người nhận đã xác minh khớp.
- Gỡ thành viên chỉ xóa hàng membership `(workspace_id, user_id)` trong Workspace đích. Không xóa Auth user, profile hoặc membership của người đó ở Workspace khác.
- Không thể gỡ Owner hiện tại hoặc làm Workspace mất Owner duy nhất. Owner transfer phải atomic; Owner cũ trở thành Member.
- Gỡ thành viên khỏi Workspace khác (ví dụ Owner của Workspace A tác động lên Workspace B) bị từ chối; biết `workspace_id`/`user_id` không tạo quyền đọc hoặc thay đổi membership Workspace B.
- Member/Viewer không được thực hiện các thao tác quản trị dành riêng cho Owner. Không có role Workspace Admin.

## Account deletion — nghiệp vụ đang triển khai

Đây là self-service email-confirmed deletion, **không phải Admin review queue**:

1. Tài khoản thuộc User Portal gửi request của chính mình (`requested`).
2. Server tạo token ngẫu nhiên, chỉ lưu SHA-256 hash; link hết hạn sau 30 phút, resend cooldown 2 phút.
3. GET `/confirm-deletion` chỉ hiển thị màn hình xác nhận; không xóa dữ liệu.
4. Chỉ POST sau khi người dùng chủ động bấm nút xác nhận mới consume token và gọi Auth Admin `deleteUser`.
5. Nếu còn Workspace membership hoặc tài khoản vẫn là Platform Admin, FK/invariant có thể chặn xóa Auth; request không được báo fulfilled.
6. Sau khi Auth user bị xóa và FK đặt `user_id = NULL`, RPC `complete_account_deletion_request(uuid)` chỉ cho `service_role` chạy để chuyển request sang `fulfilled`, xóa token hash/expiry và giữ metadata lịch sử tối thiểu. RPC idempotent.
7. Nếu Auth deletion đã thành công nhưng finalizer không xác nhận được, UI hiển thị trạng thái cần reconciliation (`ok-untracked`), không báo sai rằng Auth deletion thất bại.

Platform Admin không có màn hình review/approve/reject account deletion trong source hiện tại. Không thêm quyền hoặc quy trình này vào ma trận nếu chưa có quyết định sản phẩm và implementation mới.

## Quy tắc bảo mật bắt buộc

- Mỗi Workspace chỉ có đúng một Owner; không thể xóa/hạ quyền Owner cuối cùng hoặc Platform Admin cuối cùng.
- Platform Admin mặc định đọc private content Workspace toàn nền tảng nhưng không có quyền mutation Workspace thông thường.
- Notification inbox, read markers và preferences là dữ liệu của từng người nhận; Admin không được đọc dữ liệu riêng tư của người khác chỉ vì có quyền quản trị nền tảng.
- Không dùng `user_metadata` hoặc role do client gửi làm nguồn phân quyền.
- Mọi mutation phải được kiểm tra ở Server Action/API và database RPC/RLS phù hợp; ẩn/hiện UI không phải security boundary.
