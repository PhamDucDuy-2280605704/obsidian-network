# Route Map mục tiêu

## Public

- `/`, `/login`, `/register`
- `/forgot-password`, `/reset-password`, `/verify-email`
- `/privacy-policy`, `/terms-of-use`

## Authenticated

- `/dashboard`
- `/account/profile`
- `/account/security`
- `/account/deletion-request` — tạo và xem trạng thái request của chính mình; không có nút self-delete ngay lập tức.

## Workspace

- `/workspaces` — list, search/status tabs, create, Workspace switcher.
- `/workspaces/[workspaceId]` — overview, switcher, settings, membership, invitations, ownership transfer, archive/restore.
- `/workspace-invitations/accept?token=...` — accept invitation after authenticated session and verified matching email.

## Notifications

- `/notifications`
- `/notifications/preferences`

## Admin

- `/admin`
- `/admin/users`
- `/admin/workspaces`
- `/admin/platform-admins`
- `/admin/account-deletion-requests` — queue review/decision/fulfil chỉ dành Platform Admin.
- `/admin/audit-logs`
- `/admin/security-events`

## Guard rules

- Guest vào route riêng tư: chuyển tới login bằng return path nội bộ an toàn.
- User không thuộc Workspace: trả 404 hoặc 403 theo chính sách nhất quán, không rò rỉ sự tồn tại.
- Không phải Platform Admin vào `/admin`: 403/redirect.
- User chỉ được đọc request xóa tài khoản của chính mình; không tự sửa status/reviewer/fulfil fields.
- Account bị khóa: chặn protected mutations và áp dụng session policy.
- Không thêm route cho Chat, Tasks, Calendar, Goals, Documents, AI, Webhooks, PWA hoặc tính năng ngoài phạm vi.

Đây là route map và trạng thái implementation. Module 4 Workspace và Module 5 Notifications có source implementation trong working tree; chờ Supabase Local migration và acceptance QA. Admin UI thuộc Module 6.

<!-- OBSIDIAN MODULE 2 ROUTES START -->

## Module 2 route implementation

| Route | Trạng thái hiện tại | Bảo vệ |
|---|---|---|
| `/login` | Email/password sign-in | Public, noindex |
| `/register` | Sign-up và email confirmation | Public, noindex |
| `/forgot-password` | Gửi reset email | Public, noindex |
| `/reset-password` | Cập nhật mật khẩu từ recovery session | Public route, yêu cầu recovery session hợp lệ khi submit |
| `/verify-email` | Hướng dẫn xác minh email | Public, noindex |
| `/auth/callback` | PKCE exchange; redirect cố định | Callback, no-store |
| `/account/profile` | Xem/cập nhật profile của user hiện tại | Server `getUser()` + RLS |
| `/account/deletion-request` | Gửi/xem request của user hiện tại | Server `getUser()` + RLS |
<!-- OBSIDIAN MODULE 2 ROUTES END -->

<!-- OBSIDIAN MODULE 3 ROUTES START -->

## Module 3 route implementation — Dashboard foundation

| Route | Trạng thái hiện tại | Bảo vệ |
|---|---|---|
| `/dashboard` | Tổng quan tài khoản, profile và Workspace summary/switcher; Notifications thuộc Module 5 | Server `auth.getUser()`; profile/membership queries user-scoped và RLS |

Dashboard đọc Workspace summary/membership qua user-scoped server client, hiển thị Workspace switcher và unread notification count. `/notifications` và `/notifications/preferences` đã có source Module 5; chờ apply migration và nghiệm thu Local. Guest được chuyển về `/login?next=%2Fdashboard`. Dữ liệu cá nhân không được cache dùng chung giữa các user.
<!-- OBSIDIAN MODULE 3 ROUTES END -->
