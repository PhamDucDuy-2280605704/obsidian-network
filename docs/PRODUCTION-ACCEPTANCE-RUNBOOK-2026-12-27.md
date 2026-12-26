# OBSIDIAN NETWORK — Production Acceptance Runbook

- **Ngày lập:** 27/12/2026 (Asia/Ho_Chi_Minh)
- **Project:** `PhamDucDuy-2280605704/obsidian-network`
- **Production:** `https://obsidian-network-two.vercel.app`
- **Mục tiêu:** chốt các bước nghiệm thu còn lại mà không trộn kiểm thử tự động với thao tác làm thay đổi dữ liệu thật.

## 1. Những bằng chứng đã có

- GitHub Actions Quality #15 trên commit `fc1ce71`: SUCCESS theo lần kiểm tra trước.
- Vercel Production deployment từ `fc1ce71`: READY.
- Người dùng đã chạy validation local và báo `ALL VALIDATION STEPS PASSED` sau gói Final Readiness V1.
- Người dùng đã xác nhận SMTP TLS/authentication, email chẩn đoán đến Inbox và lời mời Workspace được gửi/accept thành công.
- Vercel Runtime Errors API trả về không có error cluster trong cửa sổ 1 giờ được truy vấn ngày 27/12. Đây không phải cam kết không có lỗi ngoài cửa sổ đó.
- Đọc raw runtime logs trong lần kiểm tra không thành công do API báo giới hạn retention của Hobby; không diễn giải lỗi truy vấn thành “không có log”.

## 2. Các bài tự động, chỉ đọc

Chạy trong PowerShell tại project root:

```powershell
node .\scripts\production-http-acceptance.mjs
node .\scripts\browser-release-acceptance.mjs
```

Có thể đổi URL đích mà không sửa source:

```powershell
$env:OBSIDIAN_BASE_URL = 'https://obsidian-network-two.vercel.app'
node .\scripts\production-http-acceptance.mjs
node .\scripts\browser-release-acceptance.mjs
Remove-Item Env:OBSIDIAN_BASE_URL
```

### Production HTTP acceptance

Chỉ gửi các GET request không đăng nhập. Kiểm tra public routes, canonical redirects, protected-route redirect, Admin login redirect, 404 handling, global security headers, CSP Report-Only, skip-link HTML và privacy/cache headers của invitation accept route. Không gửi email, tạo lời mời, tạo notification hay ghi dữ liệu.

### Browser acceptance

Dùng Playwright với Microsoft Edge channel nếu có, fallback Chromium. Kiểm tra 8 public routes tại mobile 390×844, tablet 768×1024 và desktop 1440×900; kiểm tra main focus target, skip link, overflow ngang, uncaught page errors và thu thập CSP Report-Only events. Script không đăng nhập, không submit form và không thay đổi dữ liệu. CSP events được in ra để review, không tự động bật enforcement.

Nếu máy chưa có Playwright browser executable, script sẽ báo rõ; không tự cài thêm browser hoặc package.

## 3. System Notifications — cần tài khoản thử nghiệm

**Trạng thái: NOT RUN.** Chỉ làm sau khi có một Platform Admin test account, hai user test account và được duyệt ghi/xóa test notification trên Production.

1. Chọn chế độ gửi **một tài khoản cụ thể**, không chọn broadcast.
2. Gửi notification đến User A test.
3. User A xác nhận chỉ mình nhìn thấy, mark read và kiểm tra unread count.
4. User B test xác nhận không nhìn thấy notification targeted của User A.
5. Platform Admin xóa đúng notification test; xác nhận read marker bị cascade và audit event được ghi.
6. Không dùng người dùng khách hàng làm recipient thử nghiệm. Không broadcast trong nghiệm thu.

## 4. Account Deletion — thao tác destructive

**Trạng thái: NOT RUN.** Chỉ làm với một Auth account dùng riêng, không chứa dữ liệu cần giữ, sau khi chủ tài khoản và người vận hành phê duyệt rõ ràng việc xóa vĩnh viễn.

1. Tạo/chuẩn bị một disposable test account riêng và xác nhận có thể bỏ tài khoản này.
2. Không dùng Owner/Platform Admin hoặc tài khoản chính của dự án.
3. Gửi confirmation email tới chính email test; kiểm tra cooldown, expiry và email đúng người nhận.
4. Chỉ xác nhận POST trên tài khoản disposable đó; thao tác sẽ xóa Auth user vĩnh viễn.
5. Xác nhận login không còn hoạt động và finalization request ở trạng thái phù hợp.

Không được dùng production account của anh hoặc tài khoản khách hàng để thử bước này.

## 5. PostgreSQL / pgTAP integration

**Trạng thái: NOT RUN.** Existing runner được thiết kế cho Supabase Local/Docker; dự án hiện chọn không dùng Docker/Supabase Local.

- Không chạy `supabase/tests/*.sql` trên Supabase Hosted chỉ vì các file có `BEGIN`/`ROLLBACK`.
- Transaction test có thể lấy lock, gọi privileged RPC, chạy trigger và tạo side effect trong transaction. `ROLLBACK` không thay thế việc phê duyệt môi trường.
- Chỉ bật `OBSIDIAN_PG_TEST_LOCAL=1` khi có PostgreSQL test target riêng, đúng schema/migrations và được phê duyệt.

## 6. Accessibility và CSP

- Static source tests và production browser script chỉ kiểm tra skip link, focus target, overflow, page errors và CSP Report-Only observations trên public pages.
- Authenticated Workspace/Admin pages vẫn cần test account và keyboard review riêng.
- Đọc các CSP violation theo `effectiveDirective`, `blockedURI`, `disposition`; phân biệt report-only với block thực tế.
- Không chuyển CSP sang enforcing trong đợt này. Trước enforcement cần phân loại từng violation, kiểm tra Next.js/Supabase/Auth callback/avatar/storage flows và có rollback plan.

## 7. Backup / restore và vận hành

**Trạng thái: NOT RUN.** Chỉ làm trên bản backup và môi trường restore tách biệt; không restore đè Production.

- Xác nhận người có quyền truy cập backup, nơi lưu, thời điểm và phạm vi dữ liệu.
- Tạo bản backup/export theo phương thức khả dụng của project hiện tại; không đưa `.env`, SMTP password, service-role key hoặc token vào artifact.
- Restore vào project/database thử nghiệm riêng, xác minh schema/migrations, Auth identities cần thiết và quan hệ Workspace/notification.
- Ghi thời gian khôi phục, sai lệch phát hiện và cách quay lại. Không xóa/ghi đè backup gốc.

## 8. Điều kiện được gọi là release acceptance hoàn tất

Một hạng mục chỉ được đánh dấu PASS khi có kết quả tương ứng:

- Automated source/TypeScript/lint/audit/build/smoke: output validation xanh.
- Production HTTP: `PRODUCTION HTTP ACCEPTANCE PASSED`.
- Browser public acceptance: `BROWSER ACCEPTANCE PASSED`, CSP events được review.
- System Notifications: recipient isolation + read/unread + delete/audit trên test account riêng.
- Account Deletion: chỉ trên disposable test account với phê duyệt destructive.
- PostgreSQL/pgTAP: chạy trên target isolated đúng schema; SKIP không được tính PASS.
- Backup/restore: restore exercise thành công trên target tách biệt.

**Nguyên tắc:** Không có bằng chứng thì ghi NOT RUN/NOT VERIFIED. Không dùng một smoke test để kết luận toàn bộ nghiệp vụ đã nghiệm thu.
