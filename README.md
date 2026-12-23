# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên, thông báo và quyền quản trị cấp nền tảng. Ứng dụng được xây dựng bằng Next.js, React, TypeScript và Supabase.

## Trạng thái các module

| # | Module | Trạng thái source | Phạm vi chính |
|---:|---|---|---|
| 1 | Public Home và Design System | Đã triển khai | Trang công khai, điều hướng, trang thông tin và hệ thống giao diện dùng chung. |
| 2 | Tài khoản và Xác thực | Đã triển khai | Đăng ký, xác minh email, đăng nhập, khôi phục mật khẩu, phiên SSR, hồ sơ và yêu cầu xóa tài khoản. |
| 3 | Dashboard | Đã triển khai | Tổng quan tài khoản, trạng thái Workspace, thông báo và điều hướng theo người dùng đã xác thực. |
| 4 | Workspace Management | Đã triển khai | Workspace, thành viên, Owner/Member/Viewer, lời mời, chuyển Owner và archive/restore. |
| 5 | In-app Notifications | Đã triển khai | Hộp thư thông báo, trạng thái đã đọc, lọc, phân trang và tùy chỉnh thông báo. |
| 6 | Platform Admin | Đã triển khai | Admin Portal riêng, quản lý người dùng, Workspace, thông báo hệ thống, settings và audit. |

Platform Admin là miền quyền cấp nền tảng, độc lập với vai trò Owner/Member/Viewer trong từng Workspace. User Portal và Admin Portal sử dụng hai cookie phiên riêng. Các thay đổi quyền quản trị phải được kiểm tra ở server và database, không dựa trên dữ liệu role do trình duyệt gửi lên.

## Công nghệ và cấu trúc

- Next.js App Router, React và TypeScript.
- Supabase Auth, PostgreSQL, RLS và RPC.
- `src/app/`: route, layout và Server Actions.
- `src/components/`: giao diện dùng chung và theo từng module.
- `src/lib/`: Supabase clients, session, authorization và tiện ích.
- `supabase/`: migrations, seed và database tests.
- `tests/`, `scripts/`: unit tests, smoke tests và công cụ QA.
- `docs/`: kiến trúc, phạm vi sản phẩm, bảo mật, triển khai và báo cáo QA.

## Chạy local trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm install
npm run dev
```

Mở `http://localhost:3000`.

Khi chạy production local, dừng dev server, sau đó chạy:

```powershell
npm run build
npm run start
```

## Kiểm tra mã nguồn

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm run test:smoke
```

Để xem migration history của Supabase Local và project Hosted, dùng các lệnh chỉ đọc:

```powershell
npx supabase migration list
npx supabase migration list --remote
```

Lần đối chiếu do người dùng thực hiện ngày 23/12/2026 ghi nhận 7 migration Local và Hosted đã đồng bộ. Đây là trạng thái migration history tại lần kiểm tra đó, không thay thế việc kiểm tra dữ liệu, RLS hoặc luồng runtime sau mỗi thay đổi.

## Quy tắc dữ liệu và triển khai

- Không chạy `db reset` hoặc truncate dữ liệu Hosted.
- Đọc migration và xác nhận đúng project trước khi chạy bất kỳ lệnh thay đổi database nào.
- Không đưa `.env.local`, service-role key, secret hoặc token vào Git hay gói ZIP.
- Chỉ dùng `SUPABASE_SERVICE_ROLE_KEY` ở server; tuyệt đối không expose qua `NEXT_PUBLIC_*`.
- Source có migration không đồng nghĩa migration đã được apply hoặc tính năng đã được nghiệm thu trên Production.
- Ứng dụng chưa được xác nhận deploy lên Production/Vercel. Email production, SMTP/Resend, CSP/HSTS và các kiểm thử vận hành cần được xác minh riêng theo `docs/DEPLOYMENT.md`.

## Tài liệu

- Phạm vi và module: `docs/PRODUCT-SCOPE.md`
- Kiến trúc: `docs/ARCHITECTURE.md`
- Xác thực: `docs/AUTHENTICATION.md`
- Design system: `docs/DESIGN-SYSTEM.md`
- Platform Admin: `docs/PLATFORM-ADMIN.md`
- Migration và database: `docs/DATABASE-MIGRATIONS.md`
- Cấu hình triển khai: `docs/DEPLOYMENT.md`
- Báo cáo QA và phạm vi kết quả: `docs/QA-REPORT.md`
