# Route inventory — User Portal và Admin Portal

Nguồn chính: `src/app`, `src/proxy.ts`, `src/lib/supabase` và `docs/USER-ADMIN-SEPARATION.md`.

## Nguyên tắc điều hướng

- **Public:** `/` là landing page; click logo luôn về `/`. Không thêm mục "Trang chủ" vào menu nghiệp vụ.
- **User Portal:** `/login` xác thực User. Sau đăng nhập, menu nghiệp vụ chỉ có `/overview` và `/workspace`. Chuông thông báo dẫn `/notifications`; dropdown tài khoản chứa `/profile` và Đăng xuất.
- **Admin Portal:** `/admin/login` xác thực riêng. Sidebar Admin chứa Tổng quan, Người dùng, Workspace, Thông báo, Cấu hình và Nhật ký. Topbar có nhận diện Admin, thông báo hệ thống, hồ sơ Admin và Đăng xuất Admin.
- Hai portal dùng cookie/session names khác nhau (`obsidian-user-auth-token`, `obsidian-admin-auth-token`); đăng xuất dùng `scope: "local"` để không thu hồi phiên ở portal còn lại.
- `src/proxy.ts` bảo vệ route trước khi render: Admin route chỉ đọc Admin cookie; User-private route chỉ đọc User cookie. Cả hai xác minh `current_user_is_platform_admin()` và fail closed khi không thể xác minh.
- Server Actions và API route tiếp tục kiểm tra session và role; RLS/RPC vẫn là ranh giới bảo mật cuối cùng ở PostgreSQL.

## Route User Portal

| Route | Truy cập | Chưa đăng nhập | Role Admin |
|---|---|---|---|
| `/` | công khai | landing page | landing page |
| `/login`, `/register` | xác thực User | hiển thị | `/login` từ chối tài khoản Platform Admin |
| `/overview` | User | chuyển `/login?next=...` | chuyển `/admin/login` |
| `/workspace`, `/workspace/[workspaceId]` | User | chuyển `/login?next=...` | chuyển `/admin/login` |
| `/profile` | User | chuyển `/login?next=...` | chuyển `/admin/login` |
| `/notifications`, `/notifications/preferences` | User | chuyển `/login?next=...` | chuyển `/admin/login` |
| `/workspace-invitations/accept` | User + token hợp lệ | chuyển `/login?next=...` | chuyển `/admin/login` |

Route cũ `/dashboard`, `/workspaces`, `/workspaces/[id]`, `/account/profile` được chuyển hướng về `/overview`, `/workspace`, `/workspace/[id]`, `/profile`.

## Route Admin Portal

| Route | Truy cập | Chưa đăng nhập | User thường |
|---|---|---|---|
| `/admin/login` | công khai, xác minh sau đăng nhập | hiển thị | đăng nhập bị từ chối |
| `/admin` | Platform Admin | chuyển `/admin/login?next=...` | chuyển `/admin/login` hoặc 404 từ guard |
| `/admin/users` | Platform Admin | chuyển `/admin/login` | bị chặn |
| `/admin/workspaces`, `/admin/workspaces/[id]` | Platform Admin | chuyển `/admin/login` | bị chặn |
| `/admin/notifications` | Platform Admin | chuyển `/admin/login` | bị chặn |
| `/admin/settings` | Platform Admin | chuyển `/admin/login` | bị chặn |
| `/admin/logs`, `/admin/audit`, `/admin/access-log` | Platform Admin | chuyển `/admin/login` | bị chặn |
| `/admin/profile` | Platform Admin | chuyển `/admin/login` | bị chặn |

## Auth API

| Method + route | Mục đích | Session |
|---|---|---|
| `POST /api/auth/login` | User đăng nhập; từ chối Platform Admin | User cookie |
| `POST /api/auth/logout` | User đăng xuất cục bộ | User cookie |
| `GET /api/auth/me` | User session hiện tại | User cookie |
| `POST /api/admin/auth/login` | Admin đăng nhập; role phải thuộc `platform_admins` | Admin cookie |
| `POST /api/admin/auth/logout` | Admin đăng xuất cục bộ | Admin cookie |
| `GET /api/admin/auth/me` | Admin session hiện tại | Admin cookie |

## Admin permissions

- Đọc toàn bộ Workspace thông qua các RPC `admin_*` hiện có; danh sách invitation hiển thị email đã che.
- Quản lý Auth users: khóa/mở khóa, cấp/thu hồi Platform Admin, reset mật khẩu và xóa tài khoản khi không bị FK/invariant bảo vệ.
- Archive/restore Workspace qua RPC Admin có kiểm tra role và ghi Workspace audit event; các thao tác Owner/Member vẫn do Workspace RPC hiện hữu điều khiển.
- Phát system notification, quản lý system settings và xem Admin action/access/audit logs.
- Service-role key chỉ được dùng trong Server Actions/Server Components phía máy chủ, không bao giờ đưa vào browser.

## Trạng thái kiểm thử

Kiểm thử Node (`npm test`) bao gồm route links, portal cookie separation, Auth API contracts, Server Action guards và static SQL assertions. pgTAP/SQL test yêu cầu Supabase Local/Postgres thật. Việc có migration trong source không chứng minh migration đã được apply trên project Hosted.
