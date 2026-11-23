# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên và quyền truy cập. Tên sản phẩm hiển thị được giữ thống nhất là **OBSIDIAN NETWORK**.

## Trạng thái hiện tại

- Module 1 — Public Home và Design System: giao diện công khai, điều hướng, trang thông tin, trang 404, style và responsive.
- Module 2 — Tài khoản và Xác thực: source đã triển khai; hai migration Auth đã được người dùng xác nhận apply và kiểm thử trên Supabase Local. Bằng chứng và phạm vi từng lượt QA được ghi trong `docs/QA-REPORT.md`.
- Module 3 — Dashboard: đã có nền tảng Dashboard được bảo vệ phía server, hiển thị dữ liệu tài khoản thật; phần Workspace và Notifications chờ Module 4/5. Module 4–6 chưa hoàn tất.
- Supabase Local: có hai migration thuộc Module 2 và đã được người dùng xác nhận apply/test. Chưa tạo Supabase Hosted Project, chưa cấu hình Production và chưa deploy ứng dụng.

## Quyết định nghiệp vụ đã được duyệt

- Mỗi Workspace chỉ có một Owner; chuyển quyền atomic.
- Workspace archive và giữ dữ liệu; không auto physical-delete trong release hiện tại.
- Invitation hết hạn sau 7 ngày.
- Xóa tài khoản bằng request và quy trình review/fulfil có kiểm soát, không xóa ngay khi submit.

Đây là quyết định ở tầng thiết kế; không phải các tính năng đã được triển khai.

## Yêu cầu

- Node.js 24 LTS hoặc phiên bản tương thích với Next.js 16.
- npm tương thích với `package-lock.json`.

## Chạy trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm ci
npm run dev
```

Mở `http://localhost:3000`.

## Kiểm tra

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:smoke
npm audit
npm ls eslint eslint-config-next eslint-plugin-import eslint-plugin-jsx-a11y eslint-plugin-react
```

`npm run test:smoke` chạy sau khi build thành công và tự khởi động production server cục bộ để kiểm tra các trang công khai.

## Cấu trúc chính

```text
src/
  app/
  components/
docs/
scripts/
supabase/
tests/
```

## Nguyên tắc apply

Dùng full-source ZIP trực tiếp trên thư mục dự án chính sau khi tạo backup. Giữ `.git`, `.env.local` và secrets hiện có; không chạy Git, Supabase Remote hoặc Vercel deployment tự động. Xem `docs/ZIP-APPLY.md` để áp dụng và chạy QA.

<!-- OBSIDIAN MODULE 2 README STATUS START -->

## Module 2 — Tài khoản và Xác thực

Source Module 2 và hai migration Auth đã hoàn tất trong phạm vi Local. Người dùng xác nhận migrations đã apply; unit tests, pgTAP/RLS, backfill SQL và Auth Isolation E2E đã có kết quả PASS ở các lượt được ghi trong `docs/QA-REPORT.md`. Điều này không đồng nghĩa Supabase Hosted hoặc Production đã cấu hình.
<!-- OBSIDIAN MODULE 2 README STATUS END -->
