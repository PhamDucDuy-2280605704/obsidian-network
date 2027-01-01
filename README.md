# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace với bảy module: Public Home/Design System, Account/Auth, Dashboard, Workspace Management, In-app Notifications, Platform Admin và Workspace Projects & Tasks.

## Stack

- Next.js App Router 16.5.3, React 19.3.1, TypeScript strict.
- Tailwind CSS 4, CSS Modules và design tokens.
- Supabase Auth + PostgreSQL 17, RLS và RPC.
- Node.js 24 là runtime được dùng trong GitHub Actions.

## Các module

| Module | Phạm vi |
|---|---|
| Public Home / Design System | Trang công khai, trang pháp lý, navigation và hệ thống giao diện |
| Account / Authentication | Đăng ký, xác minh, login, recovery, profile và yêu cầu xóa tài khoản qua email |
| Dashboard | Tổng quan cá nhân, Workspace, vai trò và thông báo |
| Workspace Management | Workspace, Owner/Member/Viewer, invitation, chuyển Owner, archive/restore |
| In-app Notifications | Inbox cá nhân, read state, filter, pagination và preferences |
| Platform Admin | Admin Portal riêng, users, Workspace operations, System Notifications, settings và audit/access logs |
| Workspace Projects & Tasks | Project theo Workspace, Task theo Project, Kanban, assignment, priority và due date |

Platform Admin là quyền cấp nền tảng, không phải Workspace role. User Portal và Admin Portal có session riêng. Chi tiết sản phẩm nằm trong `docs/PRODUCT-SCOPE.md`.

## Cấu trúc repository

- `src/app/`: routes, layouts, Server Actions và Route Handlers.
- `src/components/`: UI components theo module.
- `src/lib/`: server/browser clients, auth, validation và domain helpers.
- `supabase/migrations/`: migration source có thứ tự áp dụng.
- `supabase/checks/`: SQL kiểm tra chỉ đọc.
- `supabase/tests/`: SQL/pgTAP integration tests; chỉ chạy trên PostgreSQL test target riêng.
- `kiem-thu/`: Node.js source/regression tests.
  Chạy toàn bộ bộ kiểm thử Node.js bằng một lệnh `npm test`; điểm vào duy nhất là `kiem-thu/chay-toan-bo.test.mjs`. Các tệp kiểm thử theo từng miền được file này nạp tự động.
- `scripts/`: validation, smoke, production acceptance và E2E utilities.
- `docs/`: tài liệu chuẩn để phát triển, vận hành và nghiệm thu.

`node_modules/`, `.next/`, `coverage/`, `.vercel/`, file môi trường và cache là dữ liệu cục bộ; không thuộc source release và không được commit/đưa vào ZIP chia sẻ.

## Bắt đầu trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm ci
npm run dev
```

Mở `http://localhost:3000`. Cấu hình ứng dụng qua `.env.local`, dựa trên `.env.example`. Quy trình dự án hiện dùng Supabase Hosted; không yêu cầu Docker hoặc Supabase Local.

## Bộ lệnh chuẩn

Kiểm tra toàn bộ source trên Windows:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& '.\scripts\RUN-VALIDATION.ps1'
```

Lệnh trên thực hiện `npm test`, TypeScript, ESLint, `npm audit --audit-level=moderate`, production build và local production smoke.

Các lệnh thành phần:

```powershell
npm test
npm run typecheck
npm run lint
npm audit --audit-level=moderate
npm run build
npm run test:smoke
```

Nghiệm thu public Production (chỉ GET/read-only):

```powershell
npm run test:production
```

Có thể chạy riêng `npm run test:production:http` hoặc `npm run test:production:browser`. Các lệnh này truy cập URL Production được cấu hình trong script hoặc `OBSIDIAN_BASE_URL`; không đăng nhập, không gửi email và không ghi dữ liệu ứng dụng.

## Tài liệu chuẩn

| Tài liệu | Dùng khi |
|---|---|
| `docs/DEVELOPMENT-STANDARD.md` | Quy tắc nguồn sự thật, cấu trúc, quy trình thay đổi và nguyên tắc cho các lần làm việc tiếp theo |
| `docs/PRODUCT-SCOPE.md` | Module đã duyệt và tính năng ngoài phạm vi |
| `docs/ARCHITECTURE.md` | Kiến trúc hiện tại, trust boundaries và phân lớp |
| `docs/AUTHENTICATION.md` | Auth, session và phân tách User/Admin |
| `docs/WORKSPACES.md` | Đặc tả Workspace và membership |
| `docs/NOTIFICATIONS.md` | In-app Notifications và System Notifications |
| `docs/PLATFORM-ADMIN.md` | Quyền, UI và thao tác Platform Admin |
| `docs/RBAC-MATRIX.md` | Ma trận quyền |
| `docs/SECURITY.md` | Threat model và trạng thái rà soát bảo mật |
| `docs/ERD.md` | Bảng và quan hệ dữ liệu |
| `docs/DATABASE-MIGRATIONS.md` | Lịch sử migration và quy trình database |
| `docs/DEPLOYMENT.md` | Environment variables, SMTP và Vercel/Supabase deployment |
| `docs/DESIGN-SYSTEM.md` | Design tokens, typography và responsive |
| `docs/ROUTE-INVENTORY.md` | Route thực tế, quyền truy cập và các redirect |
| `docs/BROWSER-PERMISSION-E2E.md` | Permission E2E cần tài khoản thử nghiệm riêng |
| `docs/QUALITY-AND-ACCEPTANCE.md` | Lệnh test chuẩn, bằng chứng mới nhất và các gate còn NOT RUN |
| `docs/PERFORMANCE.md` | Mục tiêu và quy trình đo hiệu năng |
| `docs/BUSINESS-FLOWS.md` | Các luồng nghiệp vụ cấp cao |

## Ranh giới an toàn

- Không commit `.env`, `.env.local`, `.env.*.local`, token, cookie, service-role secret hoặc thông tin xác thực. Chỉ commit `.env.example` không chứa secret.
- `SUPABASE_SECRET_KEY` (ưu tiên, dạng `sb_secret_...`) chỉ được đọc trong server-only code; không đưa vào `NEXT_PUBLIC_*`. `SUPABASE_SERVICE_ROLE_KEY` chỉ còn là tên biến tương thích ngược cho legacy service-role JWT hoặc secret key đã cấu hình trước đây.
- Không chạy migration, `db push`, reset, SQL write hoặc thay Auth/RLS/grants trên Supabase Hosted nếu chưa được phê duyệt rõ ràng.
- Không broadcast System Notification, gửi email thử nghiệm hoặc xóa Auth user khi chưa có test account riêng và phê duyệt tương ứng.
- `--remote` chỉ dùng cho thao tác được review và phê duyệt; ưu tiên kiểm tra read-only trước.
- Không cung cấp lệnh reset database trong workflow chuẩn. Nếu cần PostgreSQL integration target, phải có môi trường test riêng được duyệt; không dùng Supabase Hosted.
- Không thay Vercel settings, environment variables, domain hay deployment khi chưa được yêu cầu.

Quy trình chi tiết và thứ tự ưu tiên tài liệu được định nghĩa trong `docs/DEVELOPMENT-STANDARD.md`.


## Kết nối môi trường phát triển với Supabase Hosted

Hướng dẫn cấu hình local-to-Hosted, Redirect URLs và hai migration đang chờ review được ghi tại [`docs/HOSTED-RECOVERY-2026-12-30.md`](./docs/HOSTED-RECOVERY-2026-12-30.md). Không tự áp dụng migration lên Hosted khi chưa được duyệt.
