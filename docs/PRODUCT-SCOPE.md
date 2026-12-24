# Phạm vi sản phẩm — OBSIDIAN NETWORK

## Mục tiêu

Xây dựng nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị nền tảng rõ ràng. Tên hiển thị thống nhất: **OBSIDIAN NETWORK**.

## Sáu module chính thức

1. **Public Home và Design System** — trang công khai, giới thiệu, header, navigation, footer, trang thông tin, lỗi và responsive.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, quên/đặt lại mật khẩu, session, profile và self-service account deletion xác nhận qua email.
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò, thông báo gần đây và điều hướng nhanh.
4. **Workspace Management** — tạo/cập nhật Workspace, thành viên, invitation, đổi role, chuyển một Owner duy nhất, archive/restore có giữ dữ liệu.
5. **In-app Notifications** — inbox cá nhân, unread/read, mark all, filter, pagination và preferences.
6. **Platform Admin** — Admin Portal riêng; quản trị người dùng, Workspace ở cấp vận hành, account status, Platform Admin, system notifications, settings, audit/access logs. Platform Admin là quyền cấp nền tảng, không phải Workspace role.

## Quyết định nghiệp vụ hiện hành

- Mỗi Workspace chỉ có một Owner; chuyển Owner phải atomic, Owner cũ trở thành Member.
- Workspace chỉ có `Owner`, `Member`, `Viewer`; không có Workspace Admin.
- Workspace archive giữ dữ liệu; không physical-delete trong release hiện tại. Invitation pending bị revoke theo transaction khi archive.
- Invitation chỉ cấp Member/Viewer, token ngẫu nhiên chỉ lưu SHA-256 hash, hết hạn 7 ngày và accept một lần sau khi email đã xác minh khớp.
- Platform Admin đọc private Workspace content toàn nền tảng nhưng không kế thừa quyền Owner. Các thao tác vận hành được cấp riêng trong Admin Portal (ví dụ archive/restore) có authorization/audit riêng.
- User Portal và Admin Portal sử dụng cookie/session riêng.
- Notification inbox/read state/preferences chỉ thuộc người nhận; Platform Admin không đọc inbox hoặc preferences của người khác.
- Account deletion là self-service email confirmation: token một lần có hạn 30 phút, resend cooldown 2 phút; GET chỉ render xác nhận, POST tường minh mới gọi Auth Admin delete; finalizer service-role-only đóng request sau khi Auth deletion thành công. **Không có Admin review/approval queue** trong source hiện tại.

## Ngoài phạm vi hiện tại

Không triển khai chat/DM, task management, Kanban, calendar, Gantt, goals, documents, file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái source và database tại checkpoint 25/12/2026

- **Module 1 — Public Home/Design System:** public pages, navigation, shared typography và responsive foundation có trong source.
- **Module 2 — Auth/Account:** email/password Auth, verification, PKCE recovery, SSR sessions, profile, self-service deletion request và email confirmation có trong source.
- **Module 3 — Dashboard:** personal overview server-authenticated, profile, Workspace entry và notification integration.
- **Module 4 — Workspace:** Owner/Member/Viewer, invitations, membership changes, ownership transfer, archive/restore và audit RPCs.
- **Module 5 — In-app Notifications:** personal inbox, read state, preferences, Workspace event notifications và Admin system notifications.
- **Module 6 — Platform Admin:** separate Admin session/portal, user/Workspace administration, system notifications, settings và audit logging.
- **V3 — Admin scalability:** user pagination/search và notification recipient search đã có trong lịch sử commit trước V4/V5.
- **V4 — Foreign-key supporting indexes:** migration `20261224124352_foreign_key_supporting_indexes.sql` có trong GitHub source và Hosted migration history. Handoff 24/12 ghi nhận 17/17 index hợp lệ.
- **V5 — Account deletion finalization:** migration `20261224124408_account_deletion_finalization.sql` có trong GitHub source và Hosted migration history; finalizer đã được kiểm tra quyền ở Hosted.
- **Supabase Hosted:** project `bgmyndhwlkglqrvfunsx`, `ACTIVE_HEALTHY`, PostgreSQL 17.12; 12/12 migration source được ghi nhận trong Hosted history tại 25/12/2026.
- **Git baseline:** local và GitHub `master` cùng commit `095b6307aeaba5e5962d20e6bc2a11e499c71904`; local working tree sạch theo output người dùng.
- **Release boundary:** chưa có bằng chứng nghiệm thu đầy đủ browser E2E/production journey; Vercel deployment vẫn được hoãn.

Xem `docs/HANDOFF-2026-12-25.md`, `docs/QA-REPORT-2026-12-25.md` và `docs/SECURITY-REVIEW-2026-12-25.md` để biết bằng chứng, giới hạn và hạng mục còn mở.
