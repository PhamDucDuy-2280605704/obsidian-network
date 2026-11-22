# Integration Notes — source archive đã rà soát

## Source được dùng

- Archive: `obsidian-network(1).rar` do người dùng tải lên ngày 22/11/2026.
- Đã đọc archive bằng libarchive và trích xuất 57 file source/project-owned.
- Đã loại khỏi working copy: `.git/`, `.next/`, `node_modules/`, `supabase/.temp/`, `*.tsbuildinfo`, cache; không đưa `.env.local`/environment secrets vào handoff. Giữ `.env.example`.
- Không thao tác hoặc ghi vào máy Windows `D:` của người dùng.

## Những phần được chỉnh trực tiếp trong source

Đã hợp nhất quyết định nghiệp vụ vào các tài liệu gốc: `TARGET-ARCHITECTURE.md`, `ERD.md`, `RBAC-MATRIX.md`, `BUSINESS-FLOWS.md`, `THREAT-MODEL.md`, `DATABASE-MIGRATIONS.md`, `SECURITY.md`, `PRODUCT-SCOPE.md`, `ROUTE-MAP.md`, `SCREEN-BREAKDOWN.md`, `TEST-PLAN.md`, `QA-REPORT.md`, `ZIP-APPLY.md`, `README.md` và tài liệu trạng thái liên quan.

- Owner: duy nhất một Owner/Workspace; transfer atomic.
- Workspace: archive và giữ dữ liệu; không auto physical-delete trong release hiện tại.
- Invitation: expiry 7 ngày.
- Account deletion: user request, controlled review/fulfil; không immediate self-delete.

## Hiện trạng kỹ thuật giữ nguyên

- Source có Module 1, docs, smoke script, unit tests, `.env.example`, Supabase config và seed placeholder.
- Module 2–6 chưa triển khai; `/login` và `/register` vẫn là trạng thái thông báo, không có Auth thật.
- Không tạo migration SQL mới; DB Local baseline và trạng thái migration không bị thay đổi bởi gói tài liệu.
- `package.json`/`package-lock.json` được cập nhật để dùng `@tailwindcss/postcss@4.3.3` + `postcss@8.5.23`; `next.config.ts` bỏ custom Tailwind Turbopack loader và bổ sung `postcss.config.mjs`. Source UI, Supabase config và seed placeholder được giữ nguyên.
- Peer dependency ESLint cần được xác minh lại bằng clean install/`npm ls`; không tự thay version.

## Không thực hiện

Không chạy Git, không thay remote, không kết nối/ghi Supabase Remote, không deploy Vercel, không đổi domain/DNS và không thay đổi database người dùng. QA chưa được mô tả là nghiệm thu toàn bộ sản phẩm.


## Runtime fix — 22/11/2026

Sau khi người dùng chạy `npm run dev`, `/` trả 500 do custom loader `@tailwindcss/turbopack` không nạp được `dist/index.js`. Đã thay bằng cấu hình Tailwind CSS 4 qua `@tailwindcss/postcss` theo tài liệu chính thức Tailwind/Next.js. Cần xác minh bằng `npm ci`, `npm run dev`, mở `http://localhost:3000`, rồi chạy lại lint/typecheck/tests/build/smoke/audit.

<!-- OBSIDIAN MODULE 2 INTEGRATION START -->

## Module 2 Auth implementation

Email/password Auth, SSR cookie sessions, PKCE callback, profile and account deletion request routes have been added to source. The database migration is generated but has not been applied. Supabase Local/Mailpit verification remains pending; no Remote or production operation was performed.
<!-- OBSIDIAN MODULE 2 INTEGRATION END -->

<!-- OBSIDIAN MODULE 2 COMPILE FIX START -->
## Module 2 source correction — 22/11/2026

- AuthForm imports were added to all AuthForm page consumers.
- AuthShell now accepts empty children for request-time Suspense fallback shells.
- The pending migration now defines the profiles.updated_at trigger function before revoking direct execution and attaches its trigger.
- No database migration was applied in this correction. Local Auth/RLS/Mailpit verification remains a separate acceptance gate.
<!-- OBSIDIAN MODULE 2 COMPILE FIX END -->