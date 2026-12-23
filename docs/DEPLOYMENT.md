# Cấu hình môi trường và triển khai

Ứng dụng **chưa được deploy**. Tài liệu này ghi những gì cần có để chạy với Supabase Hosted và để lên production.
Không bao giờ commit giá trị thật của bất kỳ biến nào bên dưới; `.env*` đã nằm trong `.gitignore` (chỉ `.env.example` được theo dõi).

## 1. Biến môi trường

| Biến | Loại | Cần khi | Ghi chú |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | công khai | luôn luôn | URL project Supabase (`https://...supabase.co`) hoặc `http://localhost:54321` khi chạy Supabase Local. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | công khai | luôn luôn | Khoá dạng `sb_publishable_...` (được phép công khai). Ứng dụng từ chối khoá không đúng dạng. |
| `SUPABASE_SERVICE_ROLE_KEY` | **bí mật, chỉ máy chủ** | Admin user management, system notifications/settings và gửi lời mời Workspace | Khoá secret của project. Dùng trong Server Actions/Server Components để quản trị Auth users và ghi dữ liệu Admin; không đặt vào `NEXT_PUBLIC_*`, không đưa lên trình duyệt. |
| `WORKSPACE_APP_URL` | máy chủ | **bắt buộc khi production**; tùy chọn khi dev | URL công khai của app, dùng để dựng liên kết trong email lời mời. Production chỉ chấp nhận `https`, không kèm tài khoản, query hay `#`. Dev mặc định `http://localhost:3000`. |
| `WORKSPACE_EMAIL_PROVIDER` | máy chủ | tùy chọn | `resend` (mặc định khi `NODE_ENV=production`) hoặc `local-smtp` (mặc định khi dev, chỉ cho Mailpit của Supabase Local). |
| `RESEND_API_KEY` | **bí mật, chỉ máy chủ** | khi provider là `resend` | Khoá API của Resend. |
| `WORKSPACE_INVITATION_FROM_EMAIL` | máy chủ | khi provider là `resend` | Địa chỉ người gửi, phải thuộc tên miền đã xác minh ở Resend. |
| `WORKSPACE_SMTP_HOST`, `WORKSPACE_SMTP_PORT`, `WORKSPACE_SMTP_FROM_EMAIL`, `WORKSPACE_SMTP_FROM_NAME` | máy chủ | chỉ `local-smtp` | Chỉ dùng với Supabase Local (host phải là `localhost`/`localhost`/`::1`, cổng mặc định 54325). Bị từ chối khi production. |

`NODE_ENV` do Next.js tự đặt (`development` khi `npm run dev`, `production` khi `npm run build` rồi `npm run start`).

### Điều gì xảy ra khi thiếu cấu hình
- Thiếu `SUPABASE_SERVICE_ROLE_KEY` hoặc `WORKSPACE_APP_URL` không hợp lệ: nút tạo lời mời báo cần cấu hình và **không tạo lời mời nào**.
- Thiếu cấu hình email (`RESEND_API_KEY`, `WORKSPACE_INVITATION_FROM_EMAIL`): lời mời được ghi nhận nhưng email không gửi được; trạng thái gửi hiển thị ở trang Workspace và Owner có thể bấm gửi lại sau khi cấu hình xong.
- **Chạy `npm run dev` với Supabase Hosted:** provider mặc định là `local-smtp` (cổng 54325 trên máy) nên sẽ không gửi được vì không có Mailpit. Muốn thử lời mời bằng project thật, đặt `WORKSPACE_EMAIL_PROVIDER=resend` cùng hai biến Resend ngay cả khi đang dev.

## 2. Resend (email lời mời)
1. Tạo tài khoản và API key ở Resend, đặt vào `RESEND_API_KEY`.
2. Xác minh tên miền gửi thư (SPF/DKIM) rồi đặt `WORKSPACE_INVITATION_FROM_EMAIL` thuộc tên miền đó.
3. Em nhớ rằng địa chỉ thử nghiệm của Resend chỉ gửi được tới email của chủ tài khoản Resend cho tới khi xác minh tên miền. Em chưa kiểm tra tài liệu hiện hành của Resend, nên hãy đọc lại trước khi dựa vào điều này.

## 3. Supabase Auth khi lên production
- **Site URL** đổi thành URL production (`https://...`); **Redirect URLs** thêm `https://<tên-miền>/**` (giữ các URL `localhost` cho dev).
- Dịch vụ gửi email mặc định của Supabase chỉ phù hợp để thử (giới hạn số thư); cấu hình SMTP riêng ở Authentication → SMTP Settings trước khi có người dùng thật.
- Giữ bật xác nhận email; độ dài mật khẩu tối thiểu 10 và yêu cầu chữ thường, chữ hoa, chữ số (khớp form đăng ký).
- Tùy chọn: dùng mẫu email "Confirm sign up" với `token_hash` để link xác minh mở được ở trình duyệt khác với nơi đăng ký (`/auth/confirm` đã hỗ trợ cả hai kiểu).

## 4. Nơi chạy ứng dụng
- `npm run build` rồi `npm run start` (Node 22 trở lên). Đặt các biến ở mục 1 trong cài đặt môi trường Production của nơi chạy, không đặt trong mã.
- Mỗi lần mở trang, máy chủ gọi Supabase nhiều lần; hãy đặt region của máy chủ gần region của project Supabase để giảm độ trễ.
- Chỉ dùng HTTPS.

## 5. Header bảo mật
Đã có (`next.config.ts`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, và quy tắc riêng cho trang lời mời. Đã tắt `X-Powered-By`.
**Chưa có:** `Content-Security-Policy` (cần thử kỹ với từng tài nguyên) và `Strict-Transport-Security` (đặt sau khi tên miền HTTPS ổn định, nên đặt ở nơi deploy).

## 6. Danh sách kiểm tra trước khi cho người dùng thật vào
- [ ] Đã áp dụng đủ migration (`npx supabase db push --dry-run --remote` không còn migration nào chờ).
- [ ] Chạy `supabase/checks/platform_admin_production_readonly_checks.sql` trong SQL Editor: mọi dòng `dat = true`.
- [ ] Apply migration `20261223120000_separate_admin_portal.sql`; xác minh hai cookie `obsidian-user-auth-token` và `obsidian-admin-auth-token` được tách biệt.
- [ ] Đã cấp Platform Admin đầu tiên và thử `/admin/login`; xác minh tài khoản User bị từ chối tại Admin Portal và ngược lại.
- [ ] Có backup và xác nhận đúng project trước mọi thao tác database phá hủy. `npm run db:reset:local` chỉ dành cho Supabase Local.
- [ ] Đã cấp Platform Admin đầu tiên (xem `docs/PLATFORM-ADMIN.md`) và có ít nhất hai quản trị viên nếu có thể.
- [ ] Đã cấu hình `SUPABASE_SERVICE_ROLE_KEY`, `WORKSPACE_APP_URL`, Resend; thử gửi một lời mời thật và chấp nhận nó bằng tài khoản thứ hai.
- [ ] Đã thử đăng ký, xác minh email, đăng nhập, quên mật khẩu bằng SMTP thật.
- [ ] Site URL và Redirect URLs của Supabase Auth trỏ đúng tên miền production.
- [ ] `npm audit --omit=dev` không có lỗ hổng; không có khoá bí mật trong mã hay lịch sử git.
- [ ] Repository GitHub ở chế độ **Private** nếu không có lý do để công khai.

## 7. Chưa làm (để không hiểu nhầm)
- Chưa deploy và chưa gửi email lời mời thật qua Resend (chưa có khoá để thử).
- Chưa có CSP và HSTS.
- Chưa có giao diện xử lý yêu cầu xóa tài khoản; các yêu cầu hiện chỉ xem được trực tiếp trong SQL Editor (Platform Admin cố ý không đọc được dữ liệu cá nhân này).
- Admin CRUD mới chưa được kiểm thử trên Supabase Hosted; cần kiểm tra khoá/mở User, role grant/revoke, notification broadcast, settings và archive/restore trước production.
- Chưa có giao diện review/fulfil yêu cầu xóa tài khoản; quy trình hiện có chỉ nhận yêu cầu và lưu dữ liệu cần review.

## Email xoa tai khoan (Gmail SMTP)

`OBSIDIAN_AUTH_SMTP_HOST`, `OBSIDIAN_AUTH_SMTP_USER`, `OBSIDIAN_AUTH_SMTP_PASS`, `OBSIDIAN_AUTH_SMTP_FROM`, `OBSIDIAN_AUTH_SMTP_SENDER_NAME`
