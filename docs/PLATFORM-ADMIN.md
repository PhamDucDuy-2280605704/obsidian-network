# Platform Admin — quyền cấp nền tảng

Platform Admin là miền quyền riêng biệt với các Workspace roles `owner`, `member`, `viewer`. Nguồn quyền duy nhất là bảng `public.platform_admins`; không lấy role từ `user_metadata` hoặc dữ liệu client có thể sửa.

## Cổng và session

- Đăng nhập tại `/admin/login`, layout và sidebar riêng.
- Admin cookie: `obsidian-admin-auth-token`.
- User cookie: `obsidian-user-auth-token`.
- Hai portal dùng Supabase Auth trong cùng project nhưng session lưu độc lập. Mọi logout sử dụng `scope: "local"`.
- Admin Portal kiểm tra `current_user_is_platform_admin()` ở Proxy, Server Component, API route và Server Action. Database/RLS/RPC vẫn enforce quyền.

## Phạm vi chức năng

| Khu vực | Quyền |
|---|---|
| `/admin` | Xem chỉ số User, Workspace, notification và Admin actions |
| `/admin/users` | Khóa/mở khóa, cấp/thu hồi Platform Admin, gửi password reset; xóa Auth user bị từ chối nếu FK hoặc Owner invariants ngăn |
| `/admin/workspaces` | Tìm kiếm, xem danh sách, archive/restore qua RPC Admin |
| `/admin/workspaces/[id]` | Đọc thông tin Workspace, thành viên, invitation đã che email và audit |
| `/admin/notifications` | Gửi thông báo toàn hệ thống hoặc đến một user |
| `/admin/settings` | Thêm/sửa/xóa JSON system settings |
| `/admin/logs`, `/admin/audit`, `/admin/access-log` | Đọc nhật ký Admin, Workspace audit và lịch sử truy cập |
| `/admin/profile` | Xem danh tính Admin và yêu cầu reset mật khẩu |

Các RPC `admin_*` để xem Workspace vẫn read-only. Các thao tác ghi mới đi qua Server Actions phía server hoặc RPC riêng, với Admin role check và audit. Không có client-side direct write vào bảng nhạy cảm.

## Cấp Platform Admin đầu tiên

Trong Supabase Local, seed đã tạo `admin@obsidian.net`. Với môi trường khác, chủ database có thể cấp quyền cho một tài khoản đã đăng ký bằng SQL Editor:

```sql
insert into public.platform_admins (user_id)
select id
from auth.users
where email = 'email-cua-quan-tri-vien@example.com'
on conflict (user_id) do nothing;
```

Kiểm tra registry bằng SQL Editor:

```sql
select user_id, granted_at, granted_by
from public.platform_admins
order by granted_at;
```

Thu hồi một Admin chỉ sau khi đã bảo đảm còn ít nhất một Platform Admin hoạt động:

```sql
delete from public.platform_admins
where user_id = (
  select id from auth.users
  where email = 'email-can-thu-hoi@example.com'
);
```

Trigger hiện hữu ngăn xóa Platform Admin cuối cùng. Không xóa hoặc truncate `platform_admins` để bootstrap lại.

## Audit và dữ liệu nhạy cảm

- Admin mutations mới ghi vào `platform_admin_action_logs`.
- Mở Workspace qua RPC `admin_open_workspace` tạo access log.
- Workspace audit log dùng metadata allow-list; archive/restore từ Admin dùng metadata `{}` hợp lệ theo constraint hiện hữu.
- Không đọc hộp thư notification cá nhân, preferences hoặc deletion request của người dùng khác.
- Lời mời hiển thị email đã che thông qua Admin projection; không hiển thị token/hash.
- Service-role key chỉ ở server. Không đặt vào `NEXT_PUBLIC_*` hoặc client bundle.

## Kiểm thử

`supabase/tests/platform_admin_rls.sql` và `supabase/checks/platform_admin_production_readonly_checks.sql` kiểm tra baseline RLS/read-only RPC. Các chức năng Admin mới cần chạy thêm `npm test` và kiểm thử trên Supabase Local sau khi apply migration `20261223120000_separate_admin_portal.sql`.

Không coi source migration là bằng chứng migration đã được apply trên Hosted.
## Kiểm soát thao tác nhạy cảm trong Admin Portal

- Khóa/mở tài khoản yêu cầu nhập `KHOA` hoặc `MO_KHOA`; cấp/thu hồi Platform Admin yêu cầu nhập `CAP_ADMIN` hoặc `THU_HOI_ADMIN`. Server Action kiểm tra mã xác nhận trước khi ghi audit hoặc gọi mutation.
- Xóa system notification và system setting đều yêu cầu nhập `XOA`; việc xác nhận được kiểm tra ở Server Action, không chỉ dựa vào giao diện.
- Password reset từ danh sách Users chỉ nhận `target_user_id`; server lấy email đích trực tiếp từ Supabase Auth và ghi audit gắn với user ID, không tin email gửi từ browser.
- Admin error messages dùng alert semantics; successful status dùng status semantics.
- Các thao tác trên vẫn ghi audit trước/sau theo quy tắc hiện hành. Không thay đổi RPC, migration, grants hoặc RLS trong đợt hardening UI/Server Actions này.