# Cấu hình môi trường và triển khai

## 1. Domain và mô hình truy cập

- Domain Production hiện dùng: `https://obsidian-network-two.vercel.app`.
- Đây là domain `vercel.app` miễn phí của project; không yêu cầu mua custom domain.
- Khách truy cập public pages không cần đăng nhập Vercel.
- Các trang User/Admin private vẫn yêu cầu đăng nhập và authorization của chính OBSIDIAN NETWORK. Không tắt app authentication để làm website công khai.
- Không dùng URL Preview hoặc URL deployment riêng làm link chính cho khách.

Commit Production, GitHub Actions run, deployment ID và acceptance evidence mới nhất chỉ được ghi tại `docs/QUALITY-AND-ACCEPTANCE.md`; không tạo checkpoint release trùng trong tài liệu này.

## 2. Biến môi trường

| Biến | Loại | Cần khi | Ghi chú |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | công khai | luôn luôn | URL project Supabase Hosted (`https://...supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | công khai | luôn luôn | Khoá dạng `sb_publishable_...`; được phép công khai. Ứng dụng từ chối khoá sai dạng hoặc placeholder. |
| `SUPABASE_SECRET_KEY` | **bí mật, chỉ máy chủ** | Admin user management, System Notifications/settings và server-side privileged operations | Dùng secret key hiện hành dạng `sb_secret_...` trong Server Actions/Server Components; tuyệt đối không đặt trong `NEXT_PUBLIC_*`. |
| `WORKSPACE_APP_URL` | máy chủ | production email links và Admin password reset | URL HTTPS công khai của app; dùng dựng invitation, account-deletion confirmation và password-reset links. Chỉ nhập origin gốc, không kèm credential, path, query hoặc fragment. |
| `WORKSPACE_EMAIL_PROVIDER` | máy chủ | tùy chọn | Production mặc định là `smtp`, tái sử dụng cùng SMTP account hiện có qua `OBSIDIAN_AUTH_SMTP_*`; development mặc định `local-smtp`. Có thể chọn `resend` nếu chủ động cấu hình. |
| `OBSIDIAN_AUTH_SMTP_HOST`, `OBSIDIAN_AUTH_SMTP_USER`, `OBSIDIAN_AUTH_SMTP_PASS`, `OBSIDIAN_AUTH_SMTP_FROM`, `OBSIDIAN_AUTH_SMTP_SENDER_NAME` | máy chủ/bí mật | SMTP cho Workspace Invitation và Account Deletion | `PASS` là secret. Transport hiện dùng implicit TLS trên cổng 465. Không commit/log các giá trị. |
| `RESEND_API_KEY` | **bí mật, chỉ máy chủ** | chỉ khi `WORKSPACE_EMAIL_PROVIDER=resend` | API key của Resend. |
| `WORKSPACE_INVITATION_FROM_EMAIL` | máy chủ | chỉ khi provider là `resend` | Sender thuộc domain đã xác minh ở Resend. |
| `WORKSPACE_SMTP_HOST`, `WORKSPACE_SMTP_PORT`, `WORKSPACE_SMTP_FROM_EMAIL`, `WORKSPACE_SMTP_FROM_NAME` | máy chủ | chỉ khi provider là `local-smtp` | SMTP local cho development; bị chặn trên Production. Không giả định Mailpit hoặc Docker có sẵn. |

`NODE_ENV` do Next.js tự đặt.

### Điều gì xảy ra khi thiếu cấu hình

- Thiếu `SUPABASE_SECRET_KEY` (hoặc biến legacy `SUPABASE_SERVICE_ROLE_KEY`) hoặc `WORKSPACE_APP_URL` không hợp lệ: thao tác server cần quyền đặc biệt/URL phải dừng và báo lỗi cấu hình, không giả lập thành công. Source hiện ưu tiên `SUPABASE_SECRET_KEY`; biến legacy chỉ duy trì tương thích ngược.
- Production mặc định dùng SMTP hiện có; thiếu một trong `OBSIDIAN_AUTH_SMTP_*` bắt buộc thì invitation không được đánh dấu sent.
- Chỉ khi chủ động chọn Resend mới cần `RESEND_API_KEY` và `WORKSPACE_INVITATION_FROM_EMAIL`.
- Thiếu SMTP account cho Account Deletion: yêu cầu không được coi là đã gửi email xác nhận.
- Development mặc định chọn `local-smtp`; khi dùng Supabase Hosted cần tự cấu hình email transport phù hợp nếu muốn gửi thư thật. Không giả định Mailpit có sẵn.

### Chạy giao diện local nhưng kết nối Supabase Hosted

- Chỉ ghi cấu hình Hosted vào `.env.local` của máy phát triển. Dùng `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` và `SUPABASE_SECRET_KEY`; không dùng `START-LOCAL-APP.ps1` của bộ Docker Local vì script đó chủ động trỏ về loopback.
- `SUPABASE_SECRET_KEY` dạng `sb_secret_...` chỉ dùng phía server. Không lưu vào `NEXT_PUBLIC_*`, không commit và không gửi trong log/chat.
- Với email confirmation/recovery quay về giao diện local, giữ Site URL Production và thêm `http://localhost:3000/**` vào Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.
- Trong development, email Workspace mặc định dùng `local-smtp`. Chỉ chuyển `WORKSPACE_EMAIL_PROVIDER=smtp` sau khi đã xoay SMTP app password bị lộ trong archive và xác minh lại SMTP host/user/from.

## 3. Supabase Auth và email

- Site URL và Redirect URLs phải khớp domain HTTPS Production; khi thay domain phải review lại.
- Email confirmation và recovery redirect cần được kiểm tra trên đúng domain.
- SMTP sender, rate limits và delivery behavior phải được kiểm tra trước khi thay đổi provider.
- Password minimum/complexity phải khớp form và cấu hình Auth thực tế.
- Leaked Password Protection đang **disabled** theo Supabase Advisor. Project hiện chọn gói Free; không nâng cấp chỉ để xóa warning. Giá trị password policy hiện tại chưa được xác minh trong checkpoint.

Tài liệu Supabase: <https://supabase.com/docs/guides/auth/password-security>

## 4. Header bảo mật

`next.config.ts` hiện đặt `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, CSP Report-Only và các header riêng cho invitation route. `poweredByHeader` được tắt. Production edge trả HSTS; không tự ý thêm hoặc thay HSTS nếu chưa review edge config.

`Content-Security-Policy-Report-Only` không enforce/chặn tài nguyên. Policy hiện cho phép inline script/style Next.js cần và HTTPS images trong lúc chưa có asset inventory đầy đủ. Chưa cấu hình `report-to`/`report-uri`; không có centralized CSP report collector. CSP Report-Only events bằng 0 trên lượt public browser acceptance không chứng minh mọi authenticated route không có violation.

Không chuyển sang `Content-Security-Policy` enforcing trước khi rà soát Auth, User/Admin, Realtime/Storage và có rollback plan riêng.

## 5. Thao tác an toàn

- Không tự promote, rollback, đổi environment variables, Deployment Protection, domain hoặc deploy nếu chưa được yêu cầu.
- Không chạy `db push`, migration apply, reset, truncate hoặc SQL write trên Supabase Hosted nếu chưa có phê duyệt rõ ràng.
- Không tạo/xóa Auth users, invitation, Workspace, System Notification hay Account Deletion fixture trên Production nếu chưa có test account và approval tương ứng.
- Không dùng tài khoản thật làm fixture; không gửi broadcast thử nghiệm tới user thật.
- Không commit `.env`, `.env.local`, API key, token, cookie, SMTP credentials hoặc confirmation URL. Chỉ commit `.env.example` không chứa secret.
