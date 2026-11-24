# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên và quyền truy cập. Tên sản phẩm hiển thị được giữ thống nhất là **OBSIDIAN NETWORK**.

## Trạng thái hiện tại

- Module 1 — Public Home và Design System: giao diện công khai, điều hướng, trang thông tin, trang 404, style và responsive.
- Module 2 — Tài khoản và Xác thực: source đã triển khai; hai migration Auth đã được người dùng xác nhận apply và kiểm thử trên Supabase Local. Bằng chứng và phạm vi từng lượt QA được ghi trong `docs/QA-REPORT.md`.
- Module 3 — Dashboard: đã có Dashboard được bảo vệ phía server, hiển thị dữ liệu tài khoản thật và liên kết/switcher Workspace từ Module 4; Notifications thuộc Module 5.
- Module 4 — Workspace Management: source implementation hoàn chỉnh đang được chuẩn bị bàn giao trong patch: Workspace create/list/settings, membership/roles, Owner transfer, invitation lifecycle, email adapter, switcher, archive/restore và protected routes. Chưa được nghiệm thu cho tới khi áp dụng source, apply migrations và final QA trên Supabase Local đạt.
- Module 5 — In-app Notifications: chưa triển khai. Module 6 — Platform Admin: chưa triển khai; Platform Admin độc lập với Workspace roles.
- Supabase Local: có hai migration thuộc Module 2 và đã được người dùng xác nhận apply/test. Chưa tạo Supabase Hosted Project, chưa cấu hình Production và chưa deploy ứng dụng.

## Quyết định nghiệp vụ đã được duyệt

- Mỗi Workspace chỉ có một Owner; chuyển quyền atomic.
- Workspace archive và giữ dữ liệu; không auto physical-delete trong release hiện tại.
- Invitation hết hạn sau 7 ngày.
- Xóa tài khoản bằng request và quy trình review/fulfil có kiểm soát, không xóa ngay khi submit.

Workspace role đã chốt: Owner, Member, Viewer; Platform Admin là miền quyền cấp nền tảng độc lập. Owner cũ trở thành Member sau transfer. Source implementation chưa đồng nghĩa module đã được nghiệm thu.

## Yêu cầu

- Node.js 24 LTS hoặc phiên bản tương thích với Next.js 16.
- npm tương thích với `package-lock.json`.

## Chạy trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm ci
npm run build
if ($LASTEXITCODE -eq 0) { npm run dev } else { throw 'Build failed; dev server was not started.' }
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

Với Module 4, dùng `APPLY-MODULE4.ps1` cùng `obsidian-network-module4-patch.zip` để kiểm tra baseline, backup ngoài repository và áp dụng các file có hash xác định. Sau đó chạy `FINAL-MODULE4-QA.ps1` một lần để apply migration Local và chạy toàn bộ QA; không dùng remote hoặc `db reset`. Giữ `.git`, `.env.local` và secrets hiện có.

<!-- OBSIDIAN MODULE 2 README STATUS START -->

## Module 2 — Tài khoản và Xác thực

Source Module 2 và hai migration Auth đã hoàn tất trong phạm vi Local. Người dùng xác nhận migrations đã apply; unit tests, pgTAP/RLS, backfill SQL và Auth Isolation E2E đã có kết quả PASS ở các lượt được ghi trong `docs/QA-REPORT.md`. Điều này không đồng nghĩa Supabase Hosted hoặc Production đã cấu hình.
<!-- OBSIDIAN MODULE 2 README STATUS END -->
