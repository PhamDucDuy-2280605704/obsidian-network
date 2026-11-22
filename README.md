# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên và quyền truy cập. Tên sản phẩm hiển thị được giữ thống nhất là **OBSIDIAN NETWORK**.

## Trạng thái hiện tại

- Module 1 — Public Home và Design System: giao diện công khai, điều hướng, trang thông tin, trang 404, style và responsive.
- Module 2 — Tài khoản và Xác thực: email/password Auth, xác minh email, recovery, SSR session và trang tài khoản đã có trong source; migration/RLS Local vẫn cần apply/test.
- Dashboard, Workspace Management, Notifications và Admin: chưa triển khai.
- Supabase: source có cấu hình Local nhưng chưa có migration; không có database backend nghiệp vụ trong source handoff này.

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

Source hiện đã có luồng email/password, xác minh email, reset password, session SSR, profile cá nhân và request xóa tài khoản có kiểm soát. Xem `docs/AUTHENTICATION.md` để cấu hình Local. Cần apply migration và chạy pgTAP trên Supabase Local trước khi đánh dấu Auth hoàn tất.
<!-- OBSIDIAN MODULE 2 README STATUS END -->
