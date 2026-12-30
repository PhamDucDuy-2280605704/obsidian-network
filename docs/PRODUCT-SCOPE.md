# Phạm vi sản phẩm — OBSIDIAN NETWORK

## Mục tiêu

Nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị cấp nền tảng. Tên sản phẩm: **OBSIDIAN NETWORK**.

## Bảy module chính thức

1. **Public Home và Design System** — landing page, navigation, footer, trang pháp lý, error states và design tokens.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, recovery, profile và self-service account deletion xác nhận qua email.
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò và thông báo gần đây.
4. **Workspace Management** — tạo/cập nhật Workspace, membership, invitations, đổi role, chuyển Owner, archive/restore.
5. **In-app Notifications** — inbox cá nhân, read state, mark all, filter, pagination, preferences và Workspace event notifications.
6. **Platform Admin** — Admin Portal riêng; users, Workspace operations, System Notifications, system settings, audit/access logs và Admin profile.
7. **Workspace Projects & Tasks** — quản lý Project theo Workspace, Task theo Project, Kanban bốn trạng thái, phân công, ưu tiên, hạn hoàn thành và lưu trữ/khôi phục mềm.

## Quyết định nghiệp vụ hiện hành

- Mỗi Workspace có đúng một Owner; transfer phải atomic; Owner cũ trở thành Member.
- Workspace roles chỉ gồm `owner`, `member`, `viewer`; không có Workspace Admin.
- Workspace archive giữ dữ liệu, không physical-delete trong release hiện tại. Pending invitations bị revoke trong transaction archive.
- Invitation chỉ cấp Member/Viewer, token ngẫu nhiên chỉ lưu SHA-256 hash, expiry mặc định 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Platform Admin là quyền cấp nền tảng, không phải Workspace role. Admin có thể đọc private Workspace theo policy nhưng không kế thừa quyền Owner.
- User Portal và Admin Portal sử dụng session/cookie riêng.
- Notification inbox/read state/preferences chỉ thuộc recipient; Platform Admin không tự động được đọc inbox cá nhân của người dùng khác.
- Account deletion dùng email confirmation, token một lần 30 phút, resend cooldown 2 phút; GET chỉ hiển thị form, POST tường minh mới gọi Auth Admin delete.
- Trong source hiện tại không có Admin review/approve/reject account-deletion queue.

## Ngoài phạm vi hiện tại

Không triển khai chat/DM, calendar, Gantt, goals, document/file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái triển khai và acceptance

Bảy module có source implementation sau khi áp dụng gói Projects & Tasks. Local validation và public Production acceptance gần nhất được ghi trong `QUALITY-AND-ACCEPTANCE.md`. Các luồng mutation như System Notifications, negative invitation cases và Account Deletion cần acceptance riêng; source tests không được tính là nghiệm thu Production.
