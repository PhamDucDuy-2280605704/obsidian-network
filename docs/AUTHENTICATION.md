# Authentication & Account Lifecycle — OBSIDIAN NETWORK

## Phạm vi

Source hiện triển khai Supabase email/password Auth, email confirmation, recovery/reset, profile, session refresh và self-service account deletion có xác nhận qua email. Không có GitHub OAuth, magic-link passwordless, phone auth hoặc MFA trong phạm vi hiện tại.

## Luồng Auth

1. User đăng ký bằng email/password; email verification theo Supabase Auth configuration.
2. `/auth/callback` xử lý PKCE code exchange và chỉ redirect tới đường dẫn nội bộ an toàn.
3. `/login` đăng nhập User Portal; Platform Admin không được dùng User Portal.
4. `/forgot-password` gửi recovery email; `/reset-password` yêu cầu recovery session hợp lệ khi submit.
5. `/verify-email` hiển thị trạng thái/hướng dẫn xác minh.
6. Server Components lấy user qua `auth.getUser()`; Proxy dùng `auth.getClaims()` để refresh/kiểm tra session sớm. Không dùng `getSession()` làm ranh giới authorization.
7. Profile chỉ được đọc/cập nhật cho `auth.uid()` hiện tại; Server Action kiểm tra lại identity trước khi mutate.
8. Tên hiển thị dùng chung giới hạn 80 code point Unicode giữa đăng ký, hồ sơ và Server Actions; bộ đếm giao diện không thay thế validation phía server.

## User Portal và Admin Portal

- User cookie: `obsidian-user-auth-token`.
- Admin cookie: `obsidian-admin-auth-token`.
- Hai portal dùng cookie/session tách biệt; Proxy chỉ xử lý đúng cookie theo route.
- User thường không vào `/admin`; Platform Admin bị từ chối ở User Portal và dùng `/admin/login`.
- Logout là local scope, không làm mất session portal còn lại.
- Server Actions và API re-check session + role; RLS/RPC là lớp bảo vệ database.

## Account deletion

- User tạo request gắn với `auth.uid()`; không thể submit cho user khác.
- Confirmation token chỉ lưu SHA-256 hash, dùng một lần, expiry 30 phút; resend cooldown 2 phút.
- GET confirmation chỉ render form; chỉ POST có explicit consent mới consume token và gọi Supabase Auth Admin delete.
- Nếu Auth deletion thành công, server gọi `complete_account_deletion_request(uuid)` qua server-only service-role client để finalize retained request.
- Finalizer idempotent; nếu finalization chưa được xác nhận, UI không báo sai rằng Auth deletion thất bại.
- Auth user deletion có thể bị FK/invariant chặn khi user còn Workspace membership hoặc là Platform Admin cuối cùng.
- Source hiện không có Admin approval/reject queue cho account deletion.

## Environment và security

- Public client chỉ sử dụng Supabase URL + publishable key.
- Service-role key chỉ ở server-only environment; không dùng `NEXT_PUBLIC_*`.
- Environment variable inventory và SMTP configuration nằm trong `DEPLOYMENT.md`.
- Không commit `.env*` ngoại trừ `.env.example`; không in token, cookies, password hoặc email confirmation URL ra logs.

## Test boundaries

Node source tests bao phủ auth callbacks, return paths, cookie separation, profile/deletion guards. SQL/pgTAP tests là integration tests; chỉ chạy khi có PostgreSQL test target đã duyệt. Account deletion end-to-end chưa được đánh dấu PASS khi chưa dùng disposable test account.
