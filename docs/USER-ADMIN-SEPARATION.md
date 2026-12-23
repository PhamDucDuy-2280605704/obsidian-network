# User Portal và Admin Portal

## Ranh giới phiên đăng nhập

OBSIDIAN NETWORK sử dụng hai phiên Supabase Auth độc lập trong cùng project:

- User Portal: cookie `obsidian-user-auth-token`, client ở `src/lib/supabase/server.ts` / `client.ts`.
- Admin Portal: cookie `obsidian-admin-auth-token`, client riêng `createSupabaseAdminServerClient()` / `createSupabaseAdminBrowserClient()`.

Mỗi thao tác đăng xuất dùng `scope: "local"` để chỉ xóa phiên của portal hiện tại, không thu hồi phiên còn lại trên cùng tài khoản. Cookie name chỉ là ranh giới lưu session, không phải quyền. Mỗi request Admin còn phải xác minh `current_user_is_platform_admin()` từ PostgreSQL. User Portal cũng từ chối tài khoản có quyền Platform Admin. Proxy, Server Component và Server Action đều fail-closed khi không thể xác minh quyền.

Không dùng chung session giữa hai portal. Một tài khoản Admin không thể đăng nhập bằng `/login`; tài khoản User không thể đăng nhập bằng `/admin/login`. Để kiểm thử đồng thời, dùng hai tài khoản riêng.

## Routes

### User Portal

- `/` trang giới thiệu công khai.
- `/login`, `/register` xác thực User.
- `/overview` dashboard cá nhân.
- `/workspace` và `/workspace/[workspaceId]` Workspace.
- `/notifications` thông báo cá nhân + thông báo hệ thống.
- `/profile` hồ sơ cá nhân.

Các route cũ `/dashboard`, `/workspaces`, `/workspaces/[workspaceId]`, `/account/profile` được chuyển hướng về route chuẩn tương ứng.

### Admin Portal

- `/admin/login` đăng nhập riêng.
- `/admin` tổng quan quản trị.
- `/admin/users` quản lý user, khóa/mở khóa, cấp/thu hồi Platform Admin, reset mật khẩu và xóa tài khoản.
- `/admin/workspaces` danh sách Workspace toàn nền tảng (các trang chi tiết hiện là chế độ chỉ đọc).
- `/admin/notifications` phát thông báo hệ thống.
- `/admin/settings` cấu hình JSON.
- `/admin/logs` nhật ký thao tác Admin và truy cập Workspace.
- `/admin/profile` hồ sơ và yêu cầu reset mật khẩu Admin.

Admin tiếp tục có các trang `/admin/audit` và `/admin/access-log` để xem nhật ký chuyên biệt.

## Phân quyền

`platform_admins` vẫn là nguồn quyền quản trị nền tảng duy nhất. User thường không thể tự cấp role Admin thông qua metadata, form hoặc client query. Việc cấp/thu hồi Admin chỉ đi qua Server Action đã xác thực Admin và service-role key phía server. Trigger database hiện hữu vẫn ngăn xóa Platform Admin cuối cùng.

Tài khoản thường là user không có dòng tương ứng trong `platform_admins`. Workspace roles vẫn là `owner`, `member`, `viewer`, độc lập với Platform Admin.

## Database và dữ liệu mẫu

Migration `20261223120000_separate_admin_portal.sql` thêm:

- `system_settings`
- `system_notifications`
- `system_notification_reads`
- `platform_admin_action_logs`
- RPC đọc/đếm/đánh dấu thông báo hệ thống.

Seed cục bộ tạo:

| Loại | Email | Mật khẩu |
|---|---|---|
| Admin | `admin@obsidian.net` | `Admin@123456` |
| User | `pduy14102004@gmail.com` | `User@123456` |
| User | `thao@obsidian.net` | `User@123456` |
| User | `minh@obsidian.net` | `User@123456` |

Mật khẩu này chỉ để test Supabase Local. Hãy đổi ngay trước khi dùng bất kỳ môi trường chia sẻ nào.

## Reset local có chủ đích

1. Khởi động Supabase Local bằng `npx supabase start`.
2. Chạy `npm run db:reset:local`.
3. Lệnh này chạy `npx supabase db reset`, xóa database LOCAL, áp dụng lại migrations và seed lại dữ liệu.
4. Không chạy lệnh này trên production/Hosted. Không dùng `supabase db reset --linked` hoặc `--db-url`.

Không có script nào trong bản dựng này tự động xóa dữ liệu Supabase Hosted. Muốn reset môi trường thật cần một quy trình bảo trì riêng, backup, review và xác nhận dự án đích.

## Cấu hình bắt buộc

Sao chép `.env.example` thành `.env.local`. User Portal cần URL và publishable key. Các thao tác Admin cần thêm `SUPABASE_SERVICE_ROLE_KEY` phía server. Không đặt service role key vào biến `NEXT_PUBLIC_*`, không đưa `.env.local` vào Git hoặc file ZIP chia sẻ.
