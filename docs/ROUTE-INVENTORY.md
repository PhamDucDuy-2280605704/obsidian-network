# Route Inventory — User Portal và Admin Portal

Nguồn đối chiếu: `src/app`, `src/proxy.ts`, `src/lib/supabase` và server actions. Đây là route inventory theo source hiện có, không phải danh sách ý tưởng tương lai.

## Nguyên tắc

- `/` là landing page công khai; logo quay về `/`.
- User Portal và Admin Portal có login/session độc lập.
- Proxy bảo vệ route trước khi render; Server Components và Server Actions tiếp tục xác minh identity/role.
- RLS/RPC là lớp bảo vệ cuối cùng tại PostgreSQL.
- Legacy aliases chuẩn hóa bằng HTTP 308, sau đó route đích vẫn áp dụng guard. Menu chính chỉ hiển thị các điểm vào thường dùng; URL tương thích không được quảng bá trong điều hướng.

## Public và Auth

| Route | Mục đích | Trạng thái truy cập |
|---|---|---|
| `/` | Public Home | Public |
| `/login`, `/register` | User Auth | Public; Platform Admin không được dùng User login |
| `/forgot-password`, `/reset-password`, `/verify-email` | Recovery/verification | Public routes; thao tác yêu cầu Auth state phù hợp |
| `/auth/callback` | PKCE exchange | Callback, redirect nội bộ allowlist |
| `/privacy-policy`, `/terms-of-use` | Legal pages | Public |
| `/not-found`, `error.tsx` | Error states | Framework route boundaries |

## User Portal

| Route | Mục đích | Chưa đăng nhập |
|---|---|---|
| `/overview` | Dashboard | `/login?next=...` |
| `/profile` | Profile cá nhân | `/login?next=...` |
| `/account/deletion-request` | Tạo/xem request xóa tài khoản của chính user | `/login?next=...` |
| `/workspace` | Danh sách/tạo/chuyển Workspace | `/login?next=...` |
| `/workspace/[workspaceId]` | Workspace detail, members, settings, invitations | `/login?next=...`; membership sai scope bị fail-closed/404 |
| `/workspace-invitations/accept` | Xem và accept lời mời sau Auth | `/login?next=...`; token cần đúng định dạng và email xác minh trùng |
| `/notifications` | Inbox cá nhân | `/login?next=...` |
| `/notifications/preferences` | Preferences cá nhân | `/login?next=...` |

### Legacy redirects

| Legacy route | Canonical route | HTTP |
|---|---|---:|
| `/dashboard` | `/overview` | 308 |
| `/account/profile` | `/profile` | 308 |
| `/workspaces` | `/workspace` | 308 |
| `/workspaces/[workspaceId]` | `/workspace/[workspaceId]` | 308 |

Redirect không bỏ qua authentication: route đích tiếp tục được bảo vệ.

## Admin Portal

| Route | Mục đích | Chưa đăng nhập |
|---|---|---|
| `/admin/login` | Admin login riêng | Public; role được kiểm tra sau sign-in |
| `/admin` | Admin overview | `/admin/login` |
| `/admin/users` | User management | `/admin/login` |
| `/admin/workspaces`, `/admin/workspaces/[id]` | Workspace operations | `/admin/login` |
| `/admin/notifications` | System Notifications | `/admin/login` |
| `/admin/settings` | System settings | `/admin/login` |
| `/admin/logs` | Điểm vào Hoạt động: nhật ký quản trị và liên kết sang kiểm toán/truy cập | `/admin/login` |
| `/admin/audit` | Audit events | `/admin/login` |
| `/admin/access-log` | Access log | `/admin/login` |
| `/admin/profile` | Admin profile | `/admin/login` |

Menu Admin chỉ có một mục **Hoạt động**; từ `/admin/logs` vẫn mở được hai trang chuyên biệt `/admin/audit` và `/admin/access-log`. Các URL chuyên biệt được giữ nguyên để bảo toàn bookmark và phân trang. User thường không được cấp Platform Admin bằng metadata hoặc client form. Platform Admin và Workspace roles là hai miền quyền độc lập.

## Auth API

| Method + route | Mục đích | Session |
|---|---|---|
| `POST /api/auth/login` | User sign-in | User cookie |
| `POST /api/auth/logout` | User local sign-out | User cookie |
| `GET /api/auth/me` | User session | User cookie |
| `POST /api/admin/auth/login` | Admin sign-in + platform role check | Admin cookie |
| `POST /api/admin/auth/logout` | Admin local sign-out | Admin cookie |
| `GET /api/admin/auth/me` | Admin session | Admin cookie |

## Security reporting API

| Method + route | Mục đích | Session |
|---|---|---|
| `POST /api/security/csp-report` | Nhận CSP Report-Only diagnostics; payload bị giới hạn kích thước và redact trước khi log | Public browser report; không đọc User/Admin session |

## Screen states

Mỗi page có dữ liệu riêng phải xử lý loading, empty, error, unauthorized và responsive state. Screen chính:
- Public: home, auth, legal, not-found/error.
- Account: profile, recovery, deletion request.
- Workspace: list/create/switch, detail/settings, members, invitation, ownership transfer, archive/restore; Project list và Kanban Tasks nằm trong context Workspace.
- Notifications: inbox, unread/read, filter, pagination, preferences.
- Admin: overview, users, Workspace detail/operations, System Notifications, settings, audit/access logs và Admin profile.

Không đưa các route cũ `/account/security`, `/admin/account-deletion-requests`, `/admin/platform-admins` hoặc `/admin/security-events` vào route thực tế nếu chúng không tồn tại trong `src/app`.
