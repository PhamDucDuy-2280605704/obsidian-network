# Phạm vi sản phẩm — OBSIDIAN NETWORK

**Checkpoint source:** GitHub `master` — `97fd845ba0072b4a4dc256b906ed9c29673a4886` (26/12/2026).

## Mục tiêu

Xây dựng nền tảng quản lý Workspace với cấu trúc thành viên, vai trò, thông báo và quản trị nền tảng rõ ràng. Tên hiển thị thống nhất: **OBSIDIAN NETWORK**.

## Sáu module chính thức

1. **Public Home và Design System** — trang công khai, giới thiệu, navigation, footer, trang thông tin, error states và responsive.
2. **Tài khoản và Xác thực** — đăng ký, xác minh email, đăng nhập/đăng xuất, quên/đặt lại mật khẩu, session, profile và self-service account deletion xác nhận qua email.
3. **Dashboard** — tổng quan cá nhân, Workspace, vai trò, thông báo gần đây và điều hướng.
4. **Workspace Management** — tạo/cập nhật Workspace, membership, invitation, đổi role, chuyển đúng một Owner, archive/restore có giữ dữ liệu.
5. **In-app Notifications** — inbox cá nhân, trạng thái đọc, mark all, filter, pagination, preferences và Workspace event notifications.
6. **Platform Admin** — Admin Portal riêng; quản lý users, Workspace operations, system notifications, settings, audit/access logs. Platform Admin là quyền cấp nền tảng, không phải Workspace role.

## Quyết định nghiệp vụ hiện hành

- Mỗi Workspace chỉ có một Owner; chuyển Owner phải atomic, Owner cũ trở thành Member.
- Workspace chỉ có `owner`, `member`, `viewer`; không có Workspace Admin.
- Workspace archive giữ dữ liệu, không physical-delete trong release hiện tại. Pending invitations bị revoke trong transaction archive.
- Invitation chỉ cấp Member/Viewer, token ngẫu nhiên chỉ lưu SHA-256 hash, hết hạn 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Platform Admin được đọc private Workspace content theo policy cấp nền tảng nhưng không kế thừa quyền Owner. Các thao tác vận hành được cấp riêng và phải audit.
- User Portal và Admin Portal sử dụng cookie/session riêng.
- Notification inbox/read state/preferences chỉ thuộc người nhận; Platform Admin không đọc inbox/preferences của người khác.
- Account deletion là self-service email confirmation: token một lần, 30 phút, resend cooldown 2 phút; GET chỉ render form, POST tường minh mới gọi Auth Admin delete; finalizer chỉ `service_role` được gọi.
- **Không có Admin review/approve/reject account deletion queue** trong source hiện tại. Không diễn giải status enum trong database thành tính năng Admin đã triển khai.

## Ngoài phạm vi hiện tại

Không triển khai chat/DM, task management, Kanban, calendar, Gantt, goals, documents, file management, AI assistant/chat/API, Google Calendar integration, GitHub OAuth, webhooks, PWA, service worker, offline mode, browser push hoặc native mobile app.

## Trạng thái source / Hosted tại checkpoint

- Sáu module có mặt trong source tree.
- `package.json`: Next.js 16.5.3, React/React DOM 19.3.1; TypeScript range `^5`.
- GitHub `master`: `97fd845ba0072b4a4dc256b906ed9c29673a4886`.
- Supabase Hosted `bgmyndhwlkglqrvfunsx`: `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-2`.
- 12/12 source migrations được ghi nhận trong Hosted migration history; latest `20261224124408`.
- 16 public tables bật RLS.
- GitHub Actions Quality run 11 (`51957807857`): 183 tổng, 181 PASS, 0 FAIL, 2 SKIP; typecheck, lint, audit, Production build và smoke PASS. Hai test PostgreSQL/Supabase Local vẫn SKIP.
- Browser Permission E2E 18/18 PASS là kết quả người dùng cung cấp ngày 25/12, phạm vi session và quyền đọc; không phải nghiệm thu invitation/email/deletion.
- Vercel Production deployment `dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa` ở trạng thái READY cho commit `97fd845`. Homepage được người dùng xác nhận truy cập công khai; CI smoke xác nhận public/auth pages và private-route redirect. Toàn bộ production user journeys (invitation email, system notification mutation, account deletion) vẫn chưa được nghiệm thu.

Xem `docs/HANDOFF-2026-12-26.md`, `docs/QA-REPORT-2026-12-26.md` và `docs/SECURITY-REVIEW-2026-12-26.md` để biết bằng chứng và giới hạn.
