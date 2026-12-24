# Cấu hình môi trường và triển khai

> **Cập nhật checkpoint 25/12/2026:** ứng dụng chưa có bằng chứng nghiệm thu production/deploy Vercel trong checkpoint này; deployment đang được hoãn. Supabase Hosted `bgmyndhwlkglqrvfunsx` đang `ACTIVE_HEALTHY`, PostgreSQL 17.12; 12/12 migration source được ghi nhận trong Hosted history. Không chạy lại migration, `db push --remote`, reset hoặc SQL write chỉ vì checklist bên dưới chưa được đánh dấu. Các mục release checklist là việc phải xác minh khi có quyết định triển khai, không phải thao tác đã thực hiện.
>
> Người dùng hiện chỉ sử dụng Supabase Hosted, không dùng Docker/Supabase Local. Các dòng lịch sử trong phần dưới có nhắc Local/Mailpit chỉ áp dụng cho môi trường local nếu sau này có thay đổi quy trình; không yêu cầu người dùng cài hoặc chạy các dịch vụ đó.

Ứng dụng **chưa được xác nhận deploy production**. Không bao giờ commit giá trị thật của bất kỳ biến nào bên dưới; `.env*` đã nằm trong `.gitignore` (chỉ `.env.example` được theo dõi).

## 1. Biến môi trường

| Biến | Loại | Cần khi | Ghi chú |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | công khai | luôn luôn | URL project Supabase Hosted (`https://...supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | công khai | luôn luôn | Khoá dạng `sb_publishable_...`; được phép công khai. Ứng dụng từ chối khoá sai dạng hoặc placeholder. |
| `SUPABASE_SERVICE_ROLE_KEY` | **bí mật, chỉ máy chủ** | Admin user management, system notifications/settings, server-side privileged operations | Khoá secret của project. Chỉ dùng Server Actions/Server Components; không đặt trong `NEXT_PUBLIC_*`, không đưa lên trình duyệt. |
| `WORKSPACE_APP_URL` | máy chủ | **bắt buộc khi production**; tùy chọn khi dev | URL công khai của app, dùng để dựng liên kết email invitation. Production chỉ chấp nhận `https`, không kèm tài khoản, query hay `#`. Dev mặc định `http://localhost:3000`. |
| `WORKSPACE_EMAIL_PROVIDER` | máy chủ | tùy chọn | `resend` hoặc `local-smtp`; xác minh provider theo code/config hiện hành trước khi bật. |
| `WORKSPACE_EMAIL_PROVIDER` | máy chủ | email invitation | Chọn provider đã được source hỗ trợ; kiểm tra cấu hình trước khi gửi. |
| `RESEND_API_KEY` | **bí mật, chỉ máy chủ** | khi provider là `resend` | Khoá API Resend. |
| `WORKSPACE_INVITATION_FROM_EMAIL` | máy chủ | khi provider là `resend` | Sender thuộc domain đã xác minh tại Resend. |
| `WORKSPACE_SMTP_HOST`, `WORKSPACE_SMTP_PORT`, `WORKSPACE_SMTP_FROM_EMAIL`, `WORKSPACE_SMTP_FROM_NAME` | máy chủ | chỉ khi dùng `local-smtp` | Cấu hình SMTP local lịch sử; không dùng trên production. |
| `OBSIDIAN_AUTH_SMTP_HOST`, `OBSIDIAN_AUTH_SMTP_USER`, `OBSIDIAN_AUTH_SMTP_PASS`, `OBSIDIAN_AUTH_SMTP_FROM`, `OBSIDIAN_AUTH_SMTP_SENDER_NAME` | máy chủ/bí mật | email xác nhận xóa tài khoản | SMTP auth mail; `PASS` là secret, không commit hoặc log. |

`NODE_ENV` do Next.js tự đặt (`development` khi `npm run dev`, `production` khi `npm run build` rồi `npm run start`).

### Điều gì xảy ra khi thiếu cấu hình

- Thiếu `SUPABASE_SERVICE_ROLE_KEY` hoặc `WORKSPACE_APP_URL` không hợp lệ: các thao tác server cần service role/URL phải dừng và báo lỗi cấu hình, không được giả lập thành công.
- Thiếu cấu hình Resend: email invitation không được đánh dấu sent; trạng thái delivery phải phản ánh lỗi/queued thực tế.
- Thiếu SMTP account deletion: request không được coi là đã gửi email xác nhận; UI phải báo gửi thất bại.
- Chạy dev với Supabase Hosted cần cấu hình đúng email provider/SMTP riêng nếu muốn gửi thư thật. Không giả định Mailpit có sẵn.

## 2. Resend và email

- Trước khi cấu hình Resend, xác minh sender domain, SPF/DKIM và giới hạn gửi theo tài khoản/dịch vụ hiện hành.
- Dùng secret server-side; không đưa API key vào client hoặc tài liệu.
- Kiểm thử email trên tài khoản thử nghiệm; không dùng email production thật như dữ liệu QA nếu không được phép.

## 3. Supabase Auth khi triển khai production

- Site URL và Redirect URLs phải khớp domain HTTPS production.
- Xác nhận email và recovery redirect phải được kiểm tra bằng browser ở đúng domain.
- Cấu hình SMTP riêng và kiểm tra rate limits trước khi cho người dùng thật truy cập.
- Password minimum/complexity phải khớp với form và setting thực tế; Leaked Password Protection hiện đang disabled theo Advisor, không được ghi là enabled.

## 4. Nơi chạy ứng dụng

- `npm run build` rồi `npm run start` (Node 22 trở lên). Đặt biến môi trường ở nơi deploy, không đặt trong mã.
- Chọn region gần Supabase project (`ap-southeast-2`) để giảm round-trip latency.
- Chỉ dùng HTTPS.

## 5. Header bảo mật

Đã có trong `next.config.ts`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, quy tắc riêng cho trang invitation và tắt `X-Powered-By`.

**Cần xác minh trước production:** Content-Security-Policy (CSP) với toàn bộ tài nguyên được dùng; Strict-Transport-Security (HSTS) sau khi HTTPS/domain ổn định; cookie flags; redirect URLs; email sender; backup/restore; rate limits; observability và incident response.

## 6. Release checklist — chưa được coi là đã hoàn thành

- [ ] Xác minh đúng project và migration history trước/sau mỗi migration đã được duyệt.
- [ ] Kiểm tra Hosted RLS, policies, grants, RPC ACL và invariants bằng read-only review/test target có kiểm soát.
- [ ] Xác minh User/Admin session separation trên browser thật.
- [ ] Xác minh Admin bootstrap và ít nhất hai admin có quy trình recovery phù hợp.
- [ ] Cấu hình `SUPABASE_SERVICE_ROLE_KEY`, `WORKSPACE_APP_URL`, Resend sender và SMTP account deletion.
- [ ] Thử register, verify email, login/logout, forgot/reset password bằng email thật ở staging.
- [ ] Thử invitation create/delivery/accept bằng hai tài khoản thử nghiệm.
- [ ] Browser test account deletion GET read-only, POST consent, Auth failure và finalization reconciliation; không xóa tài khoản thật để test.
- [ ] `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:smoke` đều có output/exit code PASS trên đúng source.
- [ ] `npm audit` và dependency review thực hiện trên lockfile chuẩn bị deploy.
- [ ] Secret scan; không có `.env`, service-role key, token hoặc credential trong Git history/package.
- [ ] Backup/restore và observability được thử trên target phù hợp.
- [ ] CSP/HSTS, HTTPS, redirect URLs và custom domain được verify.

## 7. Ranh giới hiện tại

- Vercel deployment đang được hoãn; không tạo deployment, promote alias, rollback, đổi env vars hoặc domain nếu chưa được yêu cầu.
- 12/12 migration có trong Hosted history tại 25/12/2026; không chạy lại migration cũ.
- Không có giao diện Admin review/fulfil account deletion. Source dùng self-service email confirmation và server-only finalization RPC.
- Production email thật, authenticated browser E2E và toàn bộ user journeys chưa được nghiệm thu trong checkpoint 25/12.
