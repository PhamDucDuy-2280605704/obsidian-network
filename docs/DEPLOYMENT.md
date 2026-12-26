# Cấu hình môi trường và triển khai

## 1. Trạng thái Production hiện tại — 26/12/2026

- Vercel project: `obsidian-network` (`phamducduy`).
- Production deployment: `dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa` — **READY**.
- Source: `master` / commit `97fd845ba0072b4a4dc256b906ed9c29673a4886`.
- Production aliases: `https://obsidian-network-two.vercel.app` và `https://obsidian-network-git-master-phamducduy.vercel.app`.
- `ssoProtection.enabled = true`, `deploymentType = preview`.
- `passwordProtection.enabled = false`; `trustedIps.enabled = false`.
- Người dùng đã xác nhận homepage mở trong cửa sổ ẩn danh, không yêu cầu đăng nhập Vercel.

**Phân biệt hai lớp đăng nhập:** khách truy cập trang chủ không cần tài khoản Vercel. Các trang/chức năng riêng tư của Obsidian vẫn yêu cầu đăng nhập tài khoản ứng dụng theo policy hiện có. Không tắt User/Admin authentication để làm trang chủ công khai.

Từ lần thay đổi này, dùng domain miễn phí `vercel.app` hiện có; không yêu cầu mua custom domain. Không dùng URL Preview/deployment riêng làm link chính cho khách.

## 2. Biến môi trường

| Biến | Loại | Cần khi | Ghi chú |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | công khai | luôn luôn | URL project Supabase Hosted (`https://...supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | công khai | luôn luôn | Khoá dạng `sb_publishable_...`; được phép công khai. Ứng dụng từ chối khoá sai dạng hoặc placeholder. |
| `SUPABASE_SERVICE_ROLE_KEY` | **bí mật, chỉ máy chủ** | Admin user management, system notifications/settings, server-side privileged operations | Chỉ dùng Server Actions/Server Components; không đặt trong `NEXT_PUBLIC_*`, không đưa lên trình duyệt. |
| `WORKSPACE_APP_URL` | máy chủ | bắt buộc khi production | URL công khai của app, dùng để dựng liên kết email invitation. Production chỉ chấp nhận `https`, không kèm tài khoản, query hay `#`. |
| `WORKSPACE_EMAIL_PROVIDER` | máy chủ | tùy chọn | Production mặc định là `smtp` (dùng SMTP hiện có); dev mặc định `local-smtp`. Có thể chọn `resend` nếu đã cấu hình Resend. |
| `RESEND_API_KEY` | **bí mật, chỉ máy chủ** | chỉ khi đặt provider là `resend` | Khoá API Resend; không bắt buộc khi dùng SMTP hiện có. |
| `WORKSPACE_INVITATION_FROM_EMAIL` | máy chủ | chỉ khi đặt provider là `resend` | Sender thuộc domain đã xác minh tại Resend. |
| `WORKSPACE_SMTP_HOST`, `WORKSPACE_SMTP_PORT`, `WORKSPACE_SMTP_FROM_EMAIL`, `WORKSPACE_SMTP_FROM_NAME` | máy chủ | chỉ khi dùng `local-smtp` | SMTP local dành cho phát triển; bị chặn trên Production. |
| `OBSIDIAN_AUTH_SMTP_HOST`, `OBSIDIAN_AUTH_SMTP_USER`, `OBSIDIAN_AUTH_SMTP_PASS`, `OBSIDIAN_AUTH_SMTP_FROM`, `OBSIDIAN_AUTH_SMTP_SENDER_NAME` | máy chủ/bí mật | xác nhận xóa tài khoản và Workspace Invitation khi provider là `smtp` | Invitation tái sử dụng cùng SMTP account với email xác nhận xóa tài khoản. `PASS` là secret, không commit hoặc log. Transport hiện dùng implicit TLS trên cổng 465, giống luồng xác nhận xóa tài khoản. |

`NODE_ENV` do Next.js tự đặt (`development` khi `npm run dev`, `production` khi build/start).

### Điều gì xảy ra khi thiếu cấu hình

- Thiếu `SUPABASE_SERVICE_ROLE_KEY` hoặc `WORKSPACE_APP_URL` không hợp lệ: thao tác server cần service role/URL phải dừng và báo lỗi cấu hình, không giả lập thành công.
- Production mặc định dùng `OBSIDIAN_AUTH_SMTP_*` để gửi Workspace Invitation; thiếu một trong các giá trị bắt buộc thì email không được đánh dấu sent và delivery status phải phản ánh lỗi/queued thực tế.
- Chỉ khi chủ động đặt `WORKSPACE_EMAIL_PROVIDER=resend` mới cần `RESEND_API_KEY` và `WORKSPACE_INVITATION_FROM_EMAIL`.
- Thiếu SMTP account deletion: request không được coi là đã gửi email xác nhận; UI phải báo gửi thất bại.
- Chạy dev với Supabase Hosted cần cấu hình email provider/SMTP riêng nếu muốn gửi thư thật. Không giả định Mailpit có sẵn.

## 3. Supabase Auth và email

- Site URL và Redirect URLs phải khớp domain HTTPS Production; cần kiểm tra lại khi đổi URL.
- Xác nhận email và recovery redirect cần được kiểm tra bằng browser ở đúng domain.
- Cấu hình SMTP riêng và kiểm tra rate limits trước khi cho người dùng thật sử dụng email flows.
- Password minimum/complexity phải khớp với form và setting thực tế.
- Leaked Password Protection đang **disabled** theo Supabase Advisor. Organization hiện ở gói **Free**; Supabase công bố tính năng kiểm tra mật khẩu rò rỉ HaveIBeenPwned chỉ có từ gói Pro trở lên. Không nâng cấp gói chỉ để xóa cảnh báo này; có thể duy trì minimum length/character requirements phù hợp với lựa chọn đang có trên Free. Giá trị password policy hiện tại chưa được xác minh trong checkpoint này.

Tài liệu: <https://supabase.com/docs/guides/auth/password-security>

## 4. Header bảo mật

Đã có trong `next.config.ts`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, quy tắc riêng cho trang invitation và tắt `X-Powered-By`. Production response đã được đọc thấy header HSTS do Vercel edge gửi (`max-age=63072000; includeSubDomains; preload`).

**Trong source của Production release `97fd845`:** đã thêm `Content-Security-Policy-Report-Only` (không enforce) với `default-src 'self'`, không cho object/plugin, giới hạn base/form/frame, cho phép inline script/style cần cho Next.js hiện tại và chỉ khai báo Supabase project origin cho kết nối API/WebSocket. `img-src` tạm cho HTTPS để không làm hỏng avatar/storage khi chưa có inventory đầy đủ. Header Report-Only không chặn tài nguyên. Chưa cấu hình `report-to`/`report-uri`; do đó chưa có nơi tập trung lưu báo cáo.

Full validation và CI của commit Production `97fd845` đã PASS. Việc xem CSP violations trong DevTools trên trang chủ, Auth, User Portal và Admin Portal; rà soát thêm Realtime/Storage nếu được dùng vẫn chưa thực hiện. Không chuyển sang `Content-Security-Policy` enforcement cho đến khi các vi phạm hợp lệ được xử lý và có thay đổi riêng được review.

**Vẫn cần xác minh riêng:** cookie flags, redirect URLs, email sender, backup/restore, rate limits, observability và incident response. HSTS hiện do Vercel edge trả về; không thêm HSTS mới trong source patch này.

## 5. CI / release evidence

- GitHub `master`: commit `97fd845ba0072b4a4dc256b906ed9c29673a4886`.
- GitHub Actions Quality run `51957807857` (run 11): **SUCCESS**.
- Node tests: 183 tổng, 181 PASS, 0 FAIL, 2 SKIP (các test cần PostgreSQL/Supabase Local).
- TypeScript typecheck, ESLint, `npm audit --audit-level=high`, production build và smoke test: PASS.
- `npm audit`: 0 vulnerabilities tại run trên.
- `npm ci` có peer dependency warnings do một số ESLint plugins khai báo hỗ trợ peer đến ESLint 9 trong khi project dùng ESLint 10; cài đặt và ESLint vẫn PASS. Theo dõi tương thích, không ép dependency tự động.

CI: <https://github.com/PhamDucDuy-2280605704/obsidian-network/actions/runs/51957807857>

## 6. Release checklist — các mục còn lại

- [ ] Xác minh Hosted migration history trước/sau mỗi migration đã được duyệt; không chạy lại migration cũ.
- [ ] Chạy pgTAP trên PostgreSQL target được duyệt; hai test local hiện SKIP.
- [ ] Hoàn tất browser acceptance User/Admin session separation và Workspace Owner/Member/Viewer trên browser thật.
- [ ] Cấu hình và kiểm tra Resend sender / SMTP bằng inbox test riêng.
- [ ] Thử invitation create/delivery/accept bằng hai tài khoản thử nghiệm.
- [ ] Thử system notifications với Platform Admin và recipient test account; không broadcast tới người dùng thật.
- [ ] Thử account deletion trên tài khoản test riêng, có xác nhận destructive riêng; không dùng tài khoản thật.
- [ ] Hoàn tất responsive/accessibility trên các viewport 320, 375, 768, 1024 và desktop, gồm keyboard/focus/labels/errors/contrast; kiểm tra Skip to content bằng bàn phím.
- [ ] Review CSP Report-Only violations trên các route/luồng thực tế; chỉ chuyển sang enforcement sau khi có bằng chứng và thay đổi được duyệt.
- [ ] Xác minh HTTPS, HSTS ở edge, redirect URLs, cookie flags và email sender.
- [ ] Backup/restore drill và observability/incident response trên target phù hợp.

## 7. Ranh giới an toàn

- Production deployment đã READY và homepage đã được người dùng xác nhận mở được trong cửa sổ ẩn danh. Điều này không đồng nghĩa mọi luồng nghiệp vụ production đã nghiệm thu.
- Không tự promote, rollback, đổi environment variables, Deployment Protection hoặc domain nếu chưa được yêu cầu.
- Không chạy `db push`, migration apply, reset, truncate hoặc SQL write trên Supabase Hosted nếu chưa được phê duyệt rõ ràng.
- Không tạo/xóa Auth users, invitation, Workspace, notification, account deletion request hoặc gửi email thật cho acceptance nếu chưa có test fixture và chấp thuận cụ thể.
- Không commit `.env`, service-role key, API key, token, cookie hoặc credential.
