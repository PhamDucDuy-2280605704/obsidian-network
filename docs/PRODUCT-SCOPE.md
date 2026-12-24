# Phạm vi sản phẩm — OBSIDIAN NETWORK

## Mục tiêu

Xây dựng nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị nền tảng rõ ràng. Tên hiển thị thống nhất: **OBSIDIAN NETWORK**.

## Sáu module chính thức

1. **Public Home và Design System** — trang chủ, giới thiệu, header, navigation, footer, trang tài khoản công khai, trang thông tin, lỗi và responsive.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, quên/đặt lại mật khẩu, session, profile và gửi/theo dõi yêu cầu xóa tài khoản (không xóa ngay khi submit).
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò, thông báo gần đây và điều hướng nhanh.
4. **Workspace Management** — tạo/sửa Workspace, thành viên, invitation, đổi role, chuyển một Owner duy nhất, archive/restore có giữ dữ liệu.
5. **In-app Notifications** — danh sách, unread, read/mark all, filter, pagination và preferences.
6. **Platform Admin** — quản trị người dùng/Workspace ở cấp vận hành, account status, trusted Platform Admin management, audit log và security events; không đồng nghĩa Workspace role. Quy trình xóa tài khoản hiện là self-service xác nhận email, chưa có Admin review/fulfil queue.

## Quyết định nghiệp vụ đã duyệt

- Mỗi Workspace chỉ có một Owner; chuyển Owner phải atomic.
- Workspace archive và giữ dữ liệu; không tự động physical-delete trong release hiện tại.
- Invitation hết hạn sau 7 ngày.
- Xóa tài khoản theo luồng self-service: tạo request, nhận token xác nhận email dùng một lần (30 phút), sau thao tác POST rõ ràng mới gọi Auth Admin delete; submit hoặc mở link GET không xóa tài khoản. Hiện chưa có Admin review/fulfil queue.

## Ngoài phạm vi

Không triển khai chat/DM, task management, Kanban, calendar, Gantt, goals, documents, file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái trong source hiện tại

- **Module 1 — Public Home/Design System:** public pages, navigation, shared typography and responsive foundations are present in source.
- **Module 2 — Auth/Account:** email/password Auth, verification, PKCE recovery, SSR sessions, profile and account deletion request/confirmation are present. Current deletion is self-service email confirmation, not an Admin review queue.
- **Module 3 — Dashboard:** server-authenticated personal overview with real profile, Workspace entry and notification integration.
- **Module 4 — Workspace:** Owner/Member/Viewer model, invitations, membership changes, ownership transfer, archive/restore and audit RPCs are in source and the Workspace migrations are present in Hosted history.
- **Module 5 — In-app Notifications:** personal inbox, read state, preferences and Workspace event notifications are in source; full Local PostgreSQL integration remains a separate QA item where the two opt-in database tests are skipped.
- **Module 6 — Platform Admin:** separate Admin session/portal, user and Workspace administration, system notifications and audit logging are in source. Admin account-deletion review/fulfil screens are not implemented.
- **Admin V3:** user pagination/search and recipient search were committed at `b95557e`; the user confirmed the Local UI works.
- **V4 — Performance/Governance:** 17 FK-supporting indexes and related tests are present in the user's Local working tree. The migration `20261224120027` has not been applied to Hosted.
- **V5 — Security Governance:** Hosted catalog/grant audit, regression tests for `SECURITY DEFINER` and server-managed RLS, and a Local-only account-deletion finalization RPC/migration. The migration is not applied to Hosted.
- **Hosted database:** migration `20261224114431_admin_profiles_service_role_read` has been applied; V4 and V5 migrations remain Local-only.
- **Release boundary:** latest V3 is in GitHub `master`; V4/V5 source changes have not been pushed. Vercel deployment is intentionally deferred.
<!-- OBSIDIAN MODULE 2 STATUS START -->

## Trạng thái Module 2

Auth, email verification, PKCE recovery, SSR session and profile flows are present. Account deletion is implemented as a one-time email-confirmed self-service flow: request creation sends a 30-minute token, GET is read-only, and explicit POST confirmation calls Auth Admin deletion. V5 adds a service-role-only finalizer after Auth deletion to close the retained request and clear the consumed token. It is not an Admin review/fulfil workflow. See `docs/SECURITY-REVIEW-2026-12-24.md` and `docs/QA-REPORT.md` for current evidence and remaining checks.
<!-- OBSIDIAN MODULE 2 STATUS END -->
