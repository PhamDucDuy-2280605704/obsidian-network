# Phạm vi sản phẩm — OBSIDIAN NETWORK

## Mục tiêu

Xây dựng nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị nền tảng rõ ràng. Tên hiển thị thống nhất: **OBSIDIAN NETWORK**.

## Sáu module chính thức

1. **Public Home và Design System** — trang chủ, giới thiệu, header, navigation, footer, trang tài khoản công khai, trang thông tin, lỗi và responsive.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, quên/đặt lại mật khẩu, session, profile và gửi/theo dõi yêu cầu xóa tài khoản (không xóa ngay khi submit).
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò, thông báo gần đây và điều hướng nhanh.
4. **Workspace Management** — tạo/sửa Workspace, thành viên, invitation, đổi role, chuyển một Owner duy nhất, archive/restore có giữ dữ liệu.
5. **In-app Notifications** — danh sách, unread, read/mark all, filter, pagination và preferences.
6. **Platform Admin** — quản trị người dùng/Workspace ở cấp vận hành, account status, trusted Platform Admin management, review/fulfil account deletion requests, audit log và security events; không đồng nghĩa Workspace role.

## Quyết định nghiệp vụ đã duyệt

- Mỗi Workspace chỉ có một Owner; chuyển Owner phải atomic.
- Workspace archive và giữ dữ liệu; không tự động physical-delete trong release hiện tại.
- Invitation hết hạn sau 7 ngày.
- Xóa tài khoản qua request và quy trình review/fulfil có kiểm soát; không self-delete ngay khi gửi yêu cầu.

## Ngoài phạm vi

Không triển khai chat/DM, task management, Kanban, calendar, Gantt, goals, documents, file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái trong source hiện tại

- Module 1: giao diện và public routes đã có trong source.
- Module 2: email/password Auth, email verification, password recovery, SSR session, profile và account deletion request đã có trong source; hai migration Auth được người dùng xác nhận apply và test trên Supabase Local. Xem `docs/QA-REPORT.md` để biết phạm vi từng lượt.
- Module 3: Dashboard foundation đã triển khai với xác thực server-side, dữ liệu profile thật và Workspace entry/switcher. Module 4 Workspace đã có source. Module 5 In-app Notifications có source migration, RPC, routes, preference và dashboard integration; chờ Local migration/pgTAP/final QA. Admin UI thuộc Module 6.
- Module 2 có hai migration Auth trong source và đã được người dùng xác nhận apply trên Supabase Local. Migration/RPC source cho Workspace có trong working tree Module 4; Notifications đã có migration/API source; Platform Admin trusted bootstrap và Admin UI vẫn cần triển khai riêng.
- Các quyết định nghiệp vụ ở trên đã được ghi vào thiết kế; không có nghĩa các luồng đã hoạt động.

<!-- OBSIDIAN MODULE 2 STATUS START -->

## Trạng thái Module 2

Source Module 2 có email/password Auth, email verification, password recovery, SSR session, profile, account deletion request và hai migration Auth. Người dùng xác nhận Local đã apply và test; đây không phải xác nhận Hosted/Production. Module 3 hiện có Dashboard foundation đọc Workspace summary từ Module 4; Notifications có source Module 5 nhưng chưa được xác nhận apply/QA trên Supabase Local. Module 4 chưa được nghiệm thu cho tới khi migration và final QA Local đạt.
<!-- OBSIDIAN MODULE 2 STATUS END -->
