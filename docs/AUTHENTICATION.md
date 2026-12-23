# Module 2 — Tài khoản và Xác thực

## Phạm vi triển khai

- Đăng ký bằng email và mật khẩu; yêu cầu xác minh email trước khi tài khoản được dùng như một phiên đã xác thực.
- Đăng nhập và đăng xuất bằng Supabase Auth.
- Gửi email khôi phục và đặt mật khẩu mới qua PKCE callback.
- Phiên SSR lưu bằng cookie qua `@supabase/ssr`; `src/proxy.ts` làm mới cookie bằng `getClaims()`, còn các trang riêng tư xác minh người dùng ở server bằng `auth.getUser()`.
- Hồ sơ cá nhân tối thiểu: `display_name`.
- Gửi và theo dõi yêu cầu xóa tài khoản. Gửi request không xóa Auth user, profile hoặc Workspace; xử lý review/fulfil thuộc quy trình quản trị sau này.

## Luồng xác thực

1. Register gọi `auth.signUp()` và chỉ ghi `display_name` vào user metadata để hiển thị; metadata không được dùng làm nguồn phân quyền.
2. Supabase gửi email xác minh. Link trả về `/auth/callback`, server đổi PKCE code bằng `exchangeCodeForSession()` và chỉ redirect tới các đường dẫn nội bộ đã cho phép.
3. Login gọi `signInWithPassword()`; lỗi hiển thị thông báo chung, không phân biệt email không tồn tại và mật khẩu sai.
4. Forgot password gọi `resetPasswordForEmail()` với redirect tới callback; reset gọi `updateUser({ password })` sau khi callback đã thiết lập session recovery.
5. Logout chạy Server Action, gọi Supabase Auth `signOut()` và quay về public home.
6. Trang `/account/*` không trả dữ liệu nếu `auth.getUser()` không xác thực được người dùng.

## Cấu hình Local

`.env.local` ở thư mục gốc cần hai biến public:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_LOCAL_KEY
```

Lấy URL và publishable key từ Supabase Local status output. Chỉ dùng publishable key; không đưa secret/service_role key vào `NEXT_PUBLIC_` hoặc trình duyệt. Không commit `.env.local`.

Supabase Local config yêu cầu email confirmation, mật khẩu ít nhất 10 ký tự với chữ thường/chữ hoa/chữ số, và redirect allowlist cho `localhost:3000` cùng `localhost:3000`. Email Local được giữ trong Mailpit tại `http://localhost:54324`.

Sau khi thay `supabase/config.toml`, cần restart Supabase Local để nạp cấu hình mới. Hai migration Module 2 đã được người dùng xác nhận apply trên Supabase Local. Với migration mới trong tương lai, phải xác nhận đúng Local target và đọc `npx supabase migration list` trước khi apply; không để script kiểm thử tự reset/apply database.

## Database và RLS

Migration `profiles_and_account_deletion_requests` tạo:

- `public.profiles`: một hàng cho mỗi Auth user, tự tạo bởi trigger; user chỉ SELECT/UPDATE hồ sơ của chính mình; `updated_at` được cập nhật tự động.
- `public.account_deletion_requests`: user chỉ INSERT request của mình và SELECT request của mình; không có quyền UPDATE/DELETE từ client. Một request mở cho mỗi user.
- RLS bật cho cả hai bảng. Không cấp quyền quản trị hoặc service role cho client.

`supabase/tests/auth_rls.test.sql` là bộ kiểm tra pgTAP cho profile và request isolation; chỉ chạy sau khi migration đã được áp dụng trên Supabase Local.

## Giới hạn hiện tại

- Không có OAuth, GitHub login, magic-link passwordless, phone auth hoặc MFA trong Module 2.
- Chưa có giao diện Admin review/fulfil account deletion request.
- Request deletion chỉ được ghi nhận, không thực hiện xóa tài khoản.
- Chưa có production SMTP, production redirect URLs hoặc production Auth configuration.
- Đây là bước triển khai Auth đầu tiên; không coi toàn bộ hệ thống là production-ready cho tới khi Local Auth, RLS tests và security review hoàn tất.

## Trạng thái kiểm thử Module 2 — 23/11/2026

Theo kết quả người dùng cung cấp: hai migration Auth đã apply trên Supabase Local; Node unit tests 29/29 PASS, Supabase pgTAP/DB tests 55/55 PASS ở lượt trước, backfill SQL tests 6/6 PASS, Auth Isolation E2E 3/3 PASS và cleanup PASS. ESLint, TypeScript và production build cũng đã PASS. Lượt quality runner ngày 23/11 có `Changed files: 0`, vì vậy DB tests và Auth E2E được skip ở chính lượt đó; không diễn giải chúng là vừa chạy lại.

Supabase Hosted Project chưa được tạo/cấu hình; Production SMTP, redirect URLs, schema và deployment chưa thực hiện. Module 2 hoàn tất trong phạm vi source và Local, không được gọi là Production-ready.
