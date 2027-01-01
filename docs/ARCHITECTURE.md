# Kiến trúc hiện tại — OBSIDIAN NETWORK

## Stack và cấu trúc

- Next.js App Router 16.5.3, React 19.3.1, TypeScript strict.
- Server Components là mặc định; Client Components chỉ dành cho tương tác thực sự cần state phía browser.
- Tailwind CSS 4 qua `@tailwindcss/postcss`, CSS Modules và CSS custom properties.
- Supabase SSR clients cho browser/server; PostgreSQL RLS và RPC là ranh giới dữ liệu.
- Node.js 24 là runtime CI.

```text
src/
  app/          # Next.js routes, layouts, Server Actions, Route Handlers
  components/   # UI components theo module; ui/icon.tsx là icon registry dùng chung
  lib/          # Auth, Supabase clients, validation và domain helpers
  proxy.ts      # Session refresh, canonical routes và protected-route guards
supabase/
  migrations/   # Nguồn migration duy nhất, theo thứ tự timestamp
  checks/       # SQL read-only checks
  tests/        # PostgreSQL/pgTAP integration tests
  seed.sql      # Fixture cho môi trường test/local
scripts/        # Validation, smoke, acceptance và E2E utilities
kiem-thu/          # Node.js source/regression tests
docs/           # Tài liệu chuẩn
```

Không tạo trước các thư mục `features/`, `types/`, API, dependency hoặc service chỉ để lấp cấu trúc. Chỉ thêm khi một use case trong bảy module được duyệt yêu cầu.

## Luồng tin cậy

```text
Browser
  -> Next.js Proxy / Server Component / Server Action
  -> xác thực session đúng portal
  -> kiểm tra actor, role và resource scope ở server
  -> Supabase user-scoped client / RPC được cấp quyền
  -> PostgreSQL RLS, constraints, triggers và transaction
```

- Client không phải nguồn sự thật cho `user_id`, role, membership hoặc quyền.
- Mọi mutation dùng identity từ session phía server; không tin ID/role do form gửi lên.
- RLS là lớp bảo vệ bắt buộc cho bảng exposed; RPC có quyền cao phải xác minh actor/resource scope trong database.
- Service-role key chỉ ở server-only code, không xuất hiện trong browser bundle, `NEXT_PUBLIC_*`, logs hoặc tài liệu.
- Không cache private data dùng chung giữa users hoặc Workspaces.
- Chỉ bật Realtime khi có use case đã duyệt và có policy/filter kiểm soát.
- Audit cho thao tác nhạy cảm phải ghi từ trusted server/database path; không lưu password, token, cookie hoặc secret.

## User Portal và Admin Portal

- Hai portal dùng cookie/session khác nhau: User Portal và Admin Portal không đọc/refresh cookie của nhau.
- User routes chỉ xác minh User session; Admin routes chỉ xác minh Admin session và `platform_admins`.
- Platform Admin không phải Workspace role. Platform Admin có quyền đọc private Workspace theo policy nền tảng, nhưng quyền đọc không tự động cấp quyền mutation Owner.
- Các thao tác Admin mutation phải được cấp riêng, xác nhận ở server, và audit.
- Logout một portal không được đăng xuất nhầm portal còn lại.

Chi tiết Auth/session: `AUTHENTICATION.md`; quyền: `RBAC-MATRIX.md`; route: `ROUTE-INVENTORY.md`.

## Workspace isolation

- Workspace membership luôn được kiểm tra theo cả `workspace_id` và `user_id`.
- Owner của Workspace A không được dùng quyền của A để đọc/sửa/gỡ member ở Workspace B.
- Gỡ member chỉ xóa membership join row trong đúng Workspace; không xóa Auth user/profile hoặc membership của Workspace khác.
- Mỗi Workspace có đúng một Owner; transfer phải atomic.
- Archive giữ dữ liệu, revoke pending invitations theo transaction và chặn ordinary writes/invitations; restore phải có quyền và audit.
- Invitation acceptance chỉ tạo membership sau khi token, trạng thái, hạn dùng và email đã xác minh khớp được kiểm tra.

## Database ownership

- `supabase/migrations/` là nơi duy nhất chứa migration được quản lý.
- Không duy trì bản sao migration trong thư mục template/snippet.
- `supabase/checks/` chỉ chứa truy vấn kiểm tra chỉ đọc.
- `supabase/tests/` chứa SQL/pgTAP fixtures; test SQL không mặc định được chạy trên Hosted.
- Generated Supabase state (`.temp`, `.branches`) và build/cache không phải source.

Chi tiết schema và migration: `ERD.md`, `DATABASE-MIGRATIONS.md`.

## Performance và rendering

- Ưu tiên Server Components và truy vấn đúng cột.
- Paginate dữ liệu có thể lớn như users, members, invitations và logs.
- Tránh N+1; ghép các truy vấn độc lập khi phù hợp.
- Dùng loading boundary riêng cho route con có uncached/request-time data.
- Không đưa mock data vào production UI.
- Performance targets chỉ là mục tiêu cho tới khi có đo đạc bằng browser/profiler; xem `PERFORMANCE.md`.
