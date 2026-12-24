# Authenticated Browser E2E — Permission Matrix

## Mục tiêu

Bổ sung browser verification cho các ranh giới User Portal / Admin Portal và Workspace roles trên source hiện tại. Đây là kiểm thử qua UI/API của ứng dụng local; không phải pgTAP, không phải production acceptance và không thay thế kiểm thử database.

## Phạm vi chạy

- Ứng dụng Next.js chạy tại `http://localhost:3000`.
- Ứng dụng phải được cấu hình trỏ đúng Supabase Hosted project `bgmyndhwlkglqrvfunsx`.
- Playwright dùng Chromium đã được cài sẵn.
- Bốn tài khoản riêng biệt, email đã xác minh: Workspace Owner, Member, Viewer và Platform Admin.
- Một Workspace active chứa ba User test với đúng ba role tương ứng; một Workspace active khác không có bất kỳ User test nào là member.
- Script đọc trang Workspace, auth-me endpoints, Admin Overview và Admin Workspace list. Các lần đọc không gửi form mutation.

## Phạm vi không chạy

- Không tạo, xóa, archive, restore hoặc sửa Workspace.
- Không gửi/revoke/resend invitation; không accept invitation.
- Không sửa profile, notification preferences, trạng thái đã đọc hoặc account deletion request.
- Không mở `/admin/workspaces/[workspaceId]`: source hiện gọi `admin_open_workspace`, RPC này ghi access log nên không còn là thao tác read-only.
- Không chạy migration, SQL, Supabase CLI, Docker, reset database hoặc test fixture ghi dữ liệu nghiệp vụ.
- Không deploy hoặc thay đổi Git.

**Lưu ý về Hosted Auth:** kiểm thử đăng nhập thật vào Supabase Hosted. Việc sign-in/refresh có thể cập nhật Auth sign-in metadata và tạo session tạm thời. Dùng tài khoản test chuyên dụng; script gửi logout API tương ứng khi cleanup và đóng mọi browser context. Không dùng tài khoản cá nhân hoặc production admin đang vận hành.

## Chuẩn bị một lần

1. Đảm bảo `node_modules` đã cài từ lockfile hiện tại và Playwright đã có trong dependencies.
2. Cài browser Chromium nếu máy chưa có:

   ```powershell
   npx playwright install chromium
   ```

3. Sao chép `E2E-PERMISSION-CONFIG.example` thành `.env.e2e.local` tại project root.
4. Điền credentials của bốn tài khoản test và ID/slug của hai Workspace. Không đưa nội dung `.env.e2e.local` vào Git, ZIP hoặc chat. `.gitignore` đã bỏ qua các file `.env*` ngoại trừ `.env.example`.
5. Mở Terminal thứ nhất, chạy ứng dụng local bằng cấu hình `.env.local` đang trỏ đúng Hosted project:

   ```powershell
   npm run dev
   ```

6. Trong Terminal thứ hai, chạy từ project root:

   ```powershell
   node scripts/permission-matrix-e2e.mjs
   ```

Script fail-closed nếu Supabase URL không phải `https://bgmyndhwlkglqrvfunsx.supabase.co`, base URL không phải localhost, chưa điền các confirmation flag, tài khoản trùng nhau, UUID không hợp lệ hoặc thiếu cấu hình.

## Permission matrix

| Actor | Kỳ vọng |
|---|---|
| Guest | Không vào Workspace; `/api/auth/me` và `/api/admin/auth/me` trả 401 |
| Owner | Đọc Workspace được gán; thấy settings/invitations/lifecycle; không vào Workspace ngoài membership |
| Member | Đọc Workspace được gán; không thấy Owner-only sections; không vào Workspace ngoài membership |
| Viewer | Đọc Workspace được gán; không thấy Owner-only sections; không vào Workspace ngoài membership |
| Platform Admin | Admin API/portal hoạt động; Admin cookie riêng; User API/portal không có session; thấy hai Workspace trong Admin list |
| Member tại Admin login | Bị từ chối 403 |
| Platform Admin tại User login | Bị từ chối 403 |

## Đọc kết quả

- `PASS` nghĩa là browser/API assertion đó đã được chạy trên ứng dụng local kết nối Hosted Auth.
- `FAIL` cần xem nguyên nhân, không tự động sửa role/data để làm test xanh.
- `E2E STOPPED SAFELY` nghĩa là preflight/config/browser không cho test bắt đầu hoặc có lỗi không xử lý được.
- Test không xác minh mutation, RLS dưới SQL role trực tiếp, concurrency, email delivery, browser visual/responsive hoặc production domain.

## Hạn chế cần ghi nhận

- Login vào Hosted là Auth activity; domain/business data không bị sửa bởi test flow này.
- Test yêu cầu tài khoản test đã tồn tại, verified, và dữ liệu membership/Workspace được chuẩn bị trước bởi người có thẩm quyền. Script không tự tạo fixture hay sửa quyền.
- Admin Workspace detail bị bỏ qua vì `admin_open_workspace` ghi access log. Chỉ danh sách Workspace được đọc trong suite này.
- Nếu role/UI không đúng, giữ nguyên dữ liệu và điều tra nguồn grant/membership/RPC; không dùng service-role shortcut để ép PASS.
