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

- `/workspaces`
- `/workspaces/[workspaceId]`
- `/workspaces/[workspaceId]/members`
- `/workspaces/[workspaceId]/invitations`
- `/workspaces/[workspaceId]/settings`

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

Đây là route map mục tiêu; các route trên ngoài Module 1 chưa được triển khai.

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
