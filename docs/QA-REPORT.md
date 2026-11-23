# QA Report — OBSIDIAN NETWORK source handoff

## Phạm vi source

Archive đầu vào có Module 1 Public Home, các route công khai, design tokens, smoke script, unit test, docs và Supabase Local config/seed placeholder. Module 2–6 chưa triển khai. Lượt chỉnh hiện tại thay đổi tài liệu thiết kế và handoff; không thay đổi TypeScript/TSX, package dependencies, lockfile, SQL migration hoặc Supabase config.

## Kết quả QA đã được người dùng báo cáo trên staging (21/11/2026)

| Lệnh | Trạng thái | Ghi chú |
|---|---|---|
| `npm ci` trên lockfile trong lượt đóng gói | BLOCKED | Đã thử clean install nhưng npm registry trả `EAI_AGAIN` khi phân giải `registry.npmjs.org`; lệnh timeout sau 120 giây và không tạo `node_modules`. Không thể kết luận dependency install PASS/FAIL từ lần thử này. |
| `npm run lint` | PASS | Người dùng chạy sau khi khôi phục ESLint 10.15.0. |
| `npm run typecheck` | PASS | Người dùng chạy trên staging. |
| `npm test` | PASS | 8/8 tests. |
| `npm run build` | PASS | Next.js 16.4.6/Turbopack; build hoàn tất và prerender các route công khai. |
| `npm run test:smoke` | PASS | 6/6 checks: 5 route công khai trả 200, route không tồn tại trả 404. |
| `npm audit` | PASS | 0 vulnerabilities theo output người dùng báo cáo. |
| `npm ls eslint eslint-config-next eslint-plugin-import eslint-plugin-jsx-a11y eslint-plugin-react` | FAIL/WARNING — cần xử lý | Peer dependency tree báo `invalid` do các plugin ESLint trong dependency tree chưa khai báo peer range tương thích ESLint 10; không dùng `--force` hoặc `--legacy-peer-deps` để che vấn đề. |

Các trạng thái ở trên là bằng chứng do người dùng cung cấp cho source staging trước lần cập nhật tài liệu này, không phải test run lại trong lượt đóng gói này. Vì lần sửa hiện tại chỉ thay Markdown/docs, không có thay đổi runtime dự kiến; tuy nhiên cần chạy lại QA sau khi apply gói để xác minh đúng working tree.

## Trạng thái kiểm tra trong lượt đóng gói

- Archive integrity/listing: PASS — libarchive đọc hết archive, 25,155 entries.
- Source extraction: PASS — trích xuất 57 file project-owned; loại bỏ `.git`, `.next`, `node_modules`, cache và environment secrets.
- Static documentation validation: PASS — 57 file trong working source, 22 Markdown files, UTF-8 hợp lệ, code fences cân bằng, không có replacement character.
- `npm test`: PASS — 8/8 tests trên source đã cập nhật tài liệu, Node.js 22.16.0.
- `npm ci`: BLOCKED — registry DNS `EAI_AGAIN`; timeout sau 120 giây, không tạo `node_modules`.
- Lint/typecheck/build/smoke/audit: NOT RUN trong lượt này vì dependency chưa cài được do lỗi DNS registry.
- Tài liệu quyết định nghiệp vụ: cập nhật trực tiếp trên source gốc.
- Supabase migration/RLS tests: NOT RUN; không có migration mới và không kết nối remote.
- Browser visual QA (desktop/tablet/mobile): NOT RUN trong lượt này.

## Những điểm cần đóng trước khi gọi là release-ready

1. Clean `npm ci` trên package-lock được đóng gói và giải quyết peer dependency tree ESLint; không tự đổi version khi chưa xác minh tương thích.
2. Chạy đầy đủ lệnh QA trong `ZIP-APPLY.md` trên staging.
3. Kiểm tra UI thực tế ở desktop/tablet/mobile, Vietnamese long strings, overflow, focus và keyboard.
4. Khi triển khai Module 2–6: hoàn thiện migrations, RLS/pgTAP, Auth, Workspace, notification, account deletion workflow và security tests trên Supabase Local.
5. Đo performance thật; các target LCP/INP/CLS trong Performance Plan không phải số đo hiện tại.

Không coi Module 1 QA là nghiệm thu toàn bộ sản phẩm; không có production deploy/database verification trong report này.


## Runtime finding sau khi áp dụng source — 22/11/2026

Người dùng chạy `npm run dev` trên thư mục chính và ghi nhận dev server khởi động nhưng route `/` trả HTTP 500 khi xử lý `src/app/globals.css`. Stack trace cho thấy Tailwind Node package cố nạp `@tailwindcss/turbopack/dist/index.js`, nhưng entrypoint không được tìm thấy.

### Root cause đã xác định từ source

- `next.config.ts` cấu hình custom Turbopack CSS loader `@tailwindcss/turbopack` cho mọi file `*.css`.
- Dự án dùng Tailwind CSS 4.3.3 nhưng chưa có `postcss.config.mjs` và chưa cấu hình `@tailwindcss/postcss`.
- Next.js 16/Turbopack có xử lý CSS tích hợp sẵn; Tailwind CSS 4 hướng dẫn tích hợp Next.js thông qua `@tailwindcss/postcss` và PostCSS config, không cần custom loader Turbopack.

### Sửa trong full source này

- Gỡ `@tailwindcss/turbopack` khỏi `package.json` và `package-lock.json`.
- Thêm `@tailwindcss/postcss@4.3.3` và `postcss@8.5.23` làm dev dependencies.
- Thêm `postcss.config.mjs` sử dụng plugin `@tailwindcss/postcss`.
- Gỡ custom CSS loader rules khỏi `next.config.ts`; giữ nguyên `cacheComponents` và `partialPrefetching`.
- Giữ nguyên nội dung `src/app/globals.css` và toàn bộ thiết kế giao diện.

### Trạng thái xác minh

- Source/config/lockfile consistency: PASS — kiểm tra tĩnh JSON và package entries.
- `npm test`: cần chạy lại sau khi áp dụng full source.
- `npm ci`, `npm run dev`, HTTP route `/`, `npm run build`, smoke test: NOT RUN trong môi trường đóng gói này; cần xác nhận trên máy Windows của người dùng.
- Không tuyên bố lỗi runtime đã được chứng minh khắc phục cho đến khi người dùng chạy `npm ci` và `npm run dev` thành công.

<!-- OBSIDIAN MODULE 2 QA STATUS START -->

## Module 2 — Auth handoff status

- Source checks được thêm cho SSR client, Proxy/PKCE callback, Auth forms, protected account routes và policy/migration.
- Script chạy lại `npm ci`, lint, typecheck, unit tests, build, smoke, audit và direct dependency check.
- Supabase migration được tạo nhưng không áp dụng tự động. pgTAP RLS tests và thao tác email qua Mailpit là NOT RUN cho tới khi người dùng khởi động/restart Supabase Local và apply migration.
- Không có remote DB, production email, Vercel deployment hoặc Git operation trong phần triển khai này.
<!-- OBSIDIAN MODULE 2 QA STATUS END -->

<!-- OBSIDIAN MODULE 2 COMPILE FIX QA START -->
## Module 2 source correction — 22/11/2026

- Fixed missing AuthForm imports on register, forgot-password and reset-password pages.
- Made AuthShell children optional so Suspense fallback shells type-check without children.
- Repaired the un-applied migration: define set_profile_updated_at() before revoking execution and attach its trigger to profiles.
- Added unit guards for the compile defects and added three public Auth routes to production smoke checks.

| Check | Result |
|---|---|
| ESLint | PASS |
| TypeScript | PASS |
| Unit tests | PASS |
| Production build | PASS |
| Production smoke tests | PASS |
| Security audit | PASS |
| Direct dependencies | PASS |
| Clean dependency install | PASS - npm ci passed in the immediately preceding Module 2 run; no package files changed by this correction |
| Supabase Local migration/RLS tests | NOT RUN - migration must be reviewed and then applied to Local |

The migration remains un-applied. Supabase Local Auth/email and pgTAP tests remain pending review and local application.
<!-- OBSIDIAN MODULE 2 COMPILE FIX QA END -->

## Module 2 — Local completion evidence (user-reported) — 23/11/2026

Các kết luận `NOT RUN` hoặc migration `un-applied` trong những mục QA lịch sử phía trên mô tả trạng thái trước khi người dùng apply migration trên Supabase Local. Phần này là cập nhật sau đó và thay thế trạng thái cũ về Module 2 Local; không thay đổi kết luận rằng Hosted/Production chưa được triển khai.

### Source and database scope

- Module 2 source includes email/password Auth, email confirmation, PKCE recovery, SSR cookie session, profile, account deletion request and Auth Isolation stale-form checks.
- Auth migrations in source: `20261122131621_profiles_and_account_deletion_requests.sql` and `20261122155346_backfill_existing_user_profiles.sql`.
- Người dùng xác nhận hai migration đã apply trên Supabase Local. Không có bằng chứng Hosted/Production migration hoặc deployment.

### Results from previously reported Local runs

| Check | Result | Scope / note |
|---|---|---|
| Node.js unit tests | 29/29 PASS | Trước khi thêm Dashboard regression tests của đợt này |
| Supabase DB / pgTAP tests | 55/55 PASS | Supabase Local; ở lượt chạy trước |
| Backfill SQL regression | 6/6 PASS | Supabase Local |
| Auth Isolation E2E | 3/3 PASS | Stale profile update, deletion request và sign-out |
| E2E cleanup | PASS | Theo structured output người dùng cung cấp |
| ESLint | PASS | Lượt QA người dùng cung cấp |
| TypeScript | PASS | Lượt QA người dùng cung cấp |
| `npm run build` | PASS | Lượt QA người dùng cung cấp |

### Quality runner — latest run 23/11/2026

- `Changed files: 0`.
- ESLint: PASS.
- Node.js tests: 29 passed, 0 failed.
- TypeScript: PASS.
- Supabase DB tests: SKIPPED vì không phát hiện thay đổi SQL.
- Auth Isolation E2E: SKIPPED vì không phát hiện thay đổi Auth.
- `npm run build`: PASS.
- `npm run dev`: khởi động thành công sau build.

Vì DB tests và Auth E2E được skip, không ghi chúng là đã chạy lại trong lượt mới nhất. Tất cả kết quả Local do người dùng chạy và cung cấp; không có Production verification.

## Module 3 — Dashboard foundation

Đợt triển khai này thêm `/dashboard` dưới dạng Server Component: xác thực user bằng `auth.getUser()`, đọc đúng profile theo `user.id`, hiển thị email/verification state do Auth cung cấp và các liên kết đến account routes có thật. Workspace và Notifications hiển thị trạng thái chưa triển khai, không có count/role/dữ liệu giả. Guest được kiểm tra trong production smoke script và chuyển về login. Không có migration hoặc dependency mới.

Kết quả của đợt triển khai này chỉ được cập nhật sau khi người dùng chạy quality runner; trước thời điểm đó các kiểm tra runtime/visual được ghi là PENDING.
