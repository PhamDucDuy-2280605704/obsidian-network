# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên, thông báo và quyền quản trị cấp nền tảng. Ứng dụng được xây dựng bằng Next.js, React, TypeScript và Supabase.

## Trạng thái hiện tại — checkpoint 25/12/2026

| Hạng mục | Trạng thái đã xác minh |
|---|---|
| GitHub `master` | `a4d2f76b8fece737c019c0e5501f425860491923` |
| Working tree local | Chưa xác minh lại sau commit RBAC và lần chạy Browser E2E ngày 25/12 |
| Sáu module sản phẩm | Đã có trong source |
| Supabase Hosted | `ACTIVE_HEALTHY`, PostgreSQL 17.12 |
| Migration history | 12/12 migration trong source được ghi nhận trên Hosted; mới nhất `20261224124408` |
| V4 FK indexes | Migration có trên Hosted; handoff 24/12 ghi nhận đã xác minh 17/17 index hợp lệ |
| V5 account deletion finalizer | Migration có trên Hosted; RPC có quyền `service_role` riêng |
| Vercel | Chưa xác minh deploy; hiện được hoãn, không tự triển khai |
| Authenticated permission Browser E2E | 18/18 PASS, 0 FAIL theo output người dùng ngày 25/12; chỉ kiểm tra quyền đọc/session |

Authenticated permission Browser E2E đã chạy 18/18 PASS trên localhost kết nối Supabase Hosted Auth. Đây là kiểm tra session và quyền đọc; chưa đồng nghĩa đã nghiệm thu invitation, account deletion, giao diện responsive hoặc production user journeys.

## Trạng thái các module

| # | Module | Trạng thái source | Phạm vi chính |
|---:|---|---|---|
| 1 | Public Home và Design System | Đã triển khai | Trang công khai, điều hướng, trang thông tin và hệ thống giao diện dùng chung. |
| 2 | Tài khoản và Xác thực | Đã triển khai | Đăng ký, xác minh email, đăng nhập, khôi phục mật khẩu, phiên SSR, hồ sơ và self-service account deletion xác nhận qua email. |
| 3 | Dashboard | Đã triển khai | Tổng quan tài khoản, trạng thái Workspace, thông báo và điều hướng theo người dùng đã xác thực. |
| 4 | Workspace Management | Đã triển khai | Workspace, thành viên, Owner/Member/Viewer, lời mời, chuyển Owner và archive/restore. |
| 5 | In-app Notifications | Đã triển khai | Hộp thư thông báo, trạng thái đã đọc, lọc, phân trang và tùy chỉnh thông báo. |
| 6 | Platform Admin | Đã triển khai | Admin Portal riêng, quản lý người dùng, Workspace, thông báo hệ thống, settings và audit. |

Platform Admin là miền quyền cấp nền tảng, độc lập với vai trò Owner/Member/Viewer trong từng Workspace. User Portal và Admin Portal sử dụng hai cookie phiên riêng. Quyền quản trị phải được kiểm tra ở server/database; không dựa trên role do trình duyệt gửi lên.

## Công nghệ và cấu trúc

- Next.js App Router 16.4.6, React 19.3.0 và TypeScript.
- Supabase Auth, PostgreSQL 17, RLS và RPC.
- `src/app/`: route, layout và Server Actions.
- `src/components/`: giao diện dùng chung và theo từng module.
- `src/lib/`: Supabase clients, session, authorization và tiện ích.
- `supabase/`: migrations, seed và database tests.
- `tests/`, `scripts/`: unit/static tests, smoke tests và công cụ QA.
- `docs/`: kiến trúc, phạm vi sản phẩm, bảo mật, triển khai và báo cáo QA.

## Chạy ứng dụng trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm install
npm run dev
```

Mở `http://localhost:3000`. Ứng dụng kết nối Supabase Hosted theo biến môi trường trong `.env.local`; không cần Docker/Supabase Local trong quy trình hiện tại.

## Kiểm tra mã nguồn

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm run test:smoke
```

`npm test` sử dụng Node test runner. Các file `supabase/tests/*.sql` là bộ pgTAP/SQL regression source; không được hiểu là đã chạy chỉ vì chúng có trong repository. Người dùng hiện chỉ dùng Supabase Hosted, không chạy Docker/Supabase Local. Migration history có thể kiểm tra bằng lệnh chỉ đọc `npx supabase migration list --remote` khi CLI đang link đúng project.

## Quy tắc dữ liệu và triển khai

- Không chạy `db reset`, truncate, migration apply hoặc SQL write trên Hosted nếu chưa được cho phép rõ ràng.
- Không đưa `.env.local`, service-role key, secret hoặc token vào Git hay gói ZIP.
- Chỉ dùng `SUPABASE_SERVICE_ROLE_KEY` ở server; tuyệt đối không expose qua `NEXT_PUBLIC_*`.
- Source có migration không tự chứng minh migration đã apply; hãy kiểm tra Hosted migration history khi cần.
- Không deploy/promote Vercel hoặc thay environment variables/domain nếu chưa được yêu cầu.

## Tài liệu chính

- Phạm vi và module: `docs/PRODUCT-SCOPE.md`
- Kiến trúc: `docs/ARCHITECTURE.md`
- Xác thực: `docs/AUTHENTICATION.md`
- Design system: `docs/DESIGN-SYSTEM.md`
- Platform Admin: `docs/PLATFORM-ADMIN.md`
- Ma trận quyền: `docs/RBAC-MATRIX.md`
- Migration và database: `docs/DATABASE-MIGRATIONS.md`
- Cấu hình triển khai: `docs/DEPLOYMENT.md`
- QA checkpoint hiện hành: `docs/QA-REPORT-2026-12-25.md`
- Security review hiện hành: `docs/SECURITY-REVIEW-2026-12-25.md`
- Handoff hiện hành: `docs/HANDOFF-2026-12-25.md`
- Test plan: `docs/TEST-PLAN.md`
