# Phạm vi sản phẩm — OBSIDIAN NETWORK

## Mục tiêu

Xây dựng nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị nền tảng rõ ràng. Tên hiển thị thống nhất: **OBSIDIAN NETWORK**.

## Sáu module chính thức

1. **Public Home và Design System** — trang chủ, giới thiệu, header, navigation, footer, trang tài khoản công khai, trang thông tin, lỗi và responsive.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, quên/đặt lại mật khẩu, session, profile và gửi/theo dõi yêu cầu xóa tài khoản (không xóa ngay khi submit).
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò, thông báo gần đây và điều hướng nhanh.
4. **Workspace Management** — tạo/sửa Workspace, thành viên, invitation, đổi role, chuyển một Owner duy nhất, archive/restore có giữ dữ liệu.
5. **In-app Notifications** — danh sách, unread, read/mark all, filter, pagination và preferences.
6. **Admin** — user/Workspace management, account status, Platform Admin, review/fulfil account deletion requests, audit log và security events.

## Quyết định nghiệp vụ đã duyệt

- Mỗi Workspace chỉ có một Owner; chuyển Owner phải atomic.
- Workspace archive và giữ dữ liệu; không tự động physical-delete trong release hiện tại.
- Invitation hết hạn sau 7 ngày.
- Xóa tài khoản qua request và quy trình review/fulfil có kiểm soát; không self-delete ngay khi gửi yêu cầu.

## Ngoài phạm vi

Không triển khai chat/DM, task management, Kanban, calendar, Gantt, goals, documents, file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái trong source hiện tại

- Module 1: giao diện và public routes đã có trong source.
- Module 2: `/login` và `/register` chỉ là trang thông báo trạng thái; chưa có form xác thực hoặc kết nối Supabase.
- Module 3–6: chưa triển khai.
- Chưa có database, migration hoặc API nghiệp vụ trong source này.
- Các quyết định nghiệp vụ ở trên đã được ghi vào thiết kế; không có nghĩa các luồng đã hoạt động.
