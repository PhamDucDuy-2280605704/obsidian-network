# Authenticated Browser E2E — Permission Matrix

## Mục tiêu

Bổ sung browser verification cho các ranh giới User Portal / Admin Portal và Workspace roles trên source hiện tại. Đây là kiểm thử qua UI/API của ứng dụng local; không phải pgTAP, không phải production acceptance và không thay thế kiểm thử database.

## Phạm vi chạy

- Ứng dụng Next.js chạy tại `http://localhost:3000`.
- Ứng dụng phải được cấu hình trỏ đúng Supabase Hosted project `bgmyndhwlkglqrvfunsx`.
- Playwright dùng Chromium đã được cài sẵn.
- Bốn tài khoản riêng biệt, email đã xác minh: Workspace Owner, Member, Viewer và Platform Admin.
- Một Workspace active chứa ba User test với đúng ba role tương ứng; một Workspace active khác không có bất kỳ User test nào là member.
- Script đọc Workspace, auth-me endpoints, các trang User Portal (overview, workspace list, notifications, preferences, profile và trạng thái yêu cầu xóa tài khoản) và các trang Admin read-only (overview, users, workspace list, notifications, settings, logs, audit, access log và hồ sơ Admin). Không submit form mutation.

## Phạm vi không chạy

- Không tạo, xóa, archive, restore hoặc sửa Workspace.
- Không gửi/revoke/resend invitation; không accept invitation.
- Trang `/account/deletion-request` chỉ được mở bằng GET để kiểm tra trạng thái; không submit form, gửi email hay tạo yêu cầu xóa. Không sửa profile, notification preferences hoặc trạng thái đã đọc.
- Không mở `/admin/workspaces/[workspaceId]`: source hiện gọi `admin_open_workspace`, RPC này ghi access log nên không còn là thao tác read-only.
- Không chạy migration, SQL, Supabase CLI, Docker, reset database hoặc test fixture ghi dữ liệu nghiệp vụ.
- Không deploy hoặc thay đổi Git.

**Lưu ý về Hosted Auth:** kiểm thử đăng nhập thật vào Supabase Hosted. Việc sign-in/refresh có thể cập nhật Auth sign-in metadata và tạo session tạm thời. Đây là Auth activity, không phải kiểm thử hoàn toàn read-only. Không chạy suite này khi chưa có chấp thuận rõ ràng cho side effect đó. Dùng tài khoản test chuyên dụng; script gửi logout API tương ứng khi cleanup và đóng mọi browser context. Không dùng tài khoản cá nhân hoặc production admin đang vận hành.

## Xác nhận an toàn bắt buộc

`E2E-PERMISSION-CONFIG.example` đặt mặc định cả hai cờ xác nhận ở `NO`:

- `E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=NO`
- `E2E_CONFIRM_HOSTED_AUTH_SIGNIN=NO`

Sau khi sao chép file mẫu thành `.env.e2e.local`, runner sẽ dừng an toàn cho đến khi người vận hành chủ động đổi **cả hai** cờ thành `YES`. Chỉ bật `E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES` sau khi hiểu rằng đăng nhập/refresh có thể cập nhật Auth sign-in metadata của bốn tài khoản test trên Hosted. Không cần và không được chia sẻ mật khẩu hoặc nội dung `.env.e2e.local` qua chat.

## Chuẩn bị một lần

1. Đảm bảo `node_modules` đã cài từ lockfile hiện tại và Playwright đã có trong dependencies.
2. Cài browser Chromium nếu máy chưa có:

   ```powershell
   npx playwright install chromium
   ```

3. Sao chép `E2E-PERMISSION-CONFIG.example` thành `.env.e2e.local` tại project root.
4. Điền credentials của bốn tài khoản test và ID/slug của hai Workspace. Không đưa nội dung `.env.e2e.local` vào Git, ZIP hoặc chat. `.gitignore` đã bỏ qua các file `.env*` ngoại trừ `.env.example`.
5. Chỉ sau khi review mục **Xác nhận an toàn bắt buộc** và quyết định chấp thuận Hosted Auth activity, đổi cả hai confirmation flags từ `NO` thành `YES` trong `.env.e2e.local`.
6. Mở Terminal thứ nhất, chạy ứng dụng local bằng cấu hình `.env.local` đang trỏ đúng Hosted project:

   ```powershell
   npm run dev
   ```

7. Trong Terminal thứ hai, chạy từ project root:

   ```powershell
   node scripts/permission-matrix-e2e.mjs
   ```

Script fail-closed nếu Supabase URL không phải `https://bgmyndhwlkglqrvfunsx.supabase.co`, base URL không phải localhost, chưa bật cả hai confirmation flags, tài khoản trùng nhau, UUID không hợp lệ hoặc thiếu cấu hình.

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

## Responsive và accessibility smoke tích hợp

Sau permission matrix, script kiểm tra thêm các trang công khai, đăng nhập, User Portal và Admin Portal ở các viewport 320, 375, 768, 1024 và 1440 CSS px. Các assertion tự động gồm:

- Không có horizontal overflow ở cấp document/body tại các chiều rộng trên.
- Mỗi trang được quét có đúng một `main` landmark và một `h1`.
- Link, button, summary và form control đang hiển thị có accessible name; form field có label hoặc ARIA name.
- Ảnh có thuộc tính `alt` (ảnh trang trí được phép `alt=""`).
- Một số trang đại diện phải có focus indicator nhìn thấy sau thao tác Tab bằng bàn phím.
- User/Admin account disclosure vẫn có tên mô tả ngay cả khi email bị ẩn trên màn hình nhỏ.

Script chỉ đọc trang và DOM; không bấm form, không gửi mutation. Các trang Admin detail `/admin/workspaces/[workspaceId]` vẫn bị loại trừ vì mở trang ghi access log.

Đây là responsive/structural accessibility smoke, **không phải chứng nhận WCAG 2.2**. Kiểm tra tương phản trên nền gradient, trình đọc màn hình thật, zoom 200–400%, keyboard walkthrough đầy đủ và kiểm thử trên thiết bị/browser khác vẫn cần nghiệm thu thủ công.

## Đọc kết quả

- `PASS` nghĩa là browser/API assertion đó đã được chạy trên ứng dụng local kết nối Hosted Auth.
- `FAIL` cần xem nguyên nhân, không tự động sửa role/data để làm test xanh.
- `E2E STOPPED SAFELY` nghĩa là preflight/config/browser không cho test bắt đầu hoặc có lỗi không xử lý được.
- Test không xác minh mutation, RLS dưới SQL role trực tiếp, concurrency, email delivery, pixel-perfect visual review, full WCAG/contrast hoặc production domain.

## Hạn chế cần ghi nhận

- Login vào Hosted là Auth activity; domain/business data không bị sửa bởi test flow này.
- Test yêu cầu tài khoản test đã tồn tại, verified, và dữ liệu membership/Workspace được chuẩn bị trước bởi người có thẩm quyền. Script không tự tạo fixture hay sửa quyền.
- Admin Workspace detail bị bỏ qua vì `admin_open_workspace` ghi access log. Chỉ danh sách Workspace được đọc trong suite này.
- Nếu role/UI không đúng, giữ nguyên dữ liệu và điều tra nguồn grant/membership/RPC; không dùng service-role shortcut để ép PASS.

## Cập nhật sau vòng kiểm tra responsive 320px

- Browser audit chờ route thoát trạng thái Suspense/loading trước khi đếm landmark; chỉ tính landmark, H1, control và ảnh đang hiển thị. Điều này tránh coi loading shell và nội dung đã resolve trong cùng chu kỳ streaming là hai landmark đồng thời.
- Workspace detail tại breakpoint mobile giới hạn min-width của grid item, rail và card; nav ngang vẫn cuộn bên trong rail, không nới rộng document. Nhãn trạng thái trong context header được phép xuống dòng; slug dài có thể wrap.
- Khi có horizontal overflow, script in tối đa 8 phần tử vượt biên cùng tọa độ để định vị lỗi, thay vì chỉ báo scrollWidth tổng.

Đây vẫn là responsive/structural accessibility smoke tự động, không phải chứng nhận WCAG.

Trạng thái QA tổng hợp, các route acceptance và gate chưa chạy nằm trong `QUALITY-AND-ACCEPTANCE.md`.
