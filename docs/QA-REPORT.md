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


## Module 4 Workspace implementation — working tree 24/11/2026

Phần này ghi nhận source và test artifacts đã được bổ sung; **không phải kết quả QA**.

- 4A migration được chỉnh về đúng ba Workspace role `owner`, `member`, `viewer`; RPC quản trị giới hạn Owner; transfer hạ Owner cũ xuống Member.
- 4A pgTAP được chỉnh tương ứng.
- 4B invitation migration template và pgTAP được bổ sung: token hash, verified-email accept, one-time token, revoke/resend rotation, service-role delivery bookkeeping và revoke pending invitations khi archive.
- Next.js server actions và UI được thêm: Workspace list/create, dashboard context, selector, settings, member management, invitation, accept, transfer, archive/restore.
- Local email adapter dùng SMTP port 54325; Mailpit capture UI port 54324. Production adapter Resend có mặt nhưng chưa được cấu hình hoặc kiểm thử.
- `supabase/config.toml` bật `local_smtp.smtp_port = 54325`.
- SQL migration, pgTAP, lint, typecheck, Node tests, production build, smoke tests, browser/mobile QA và email end-to-end: **NOT RUN** theo quy trình chỉ kiểm thử một đợt sau khi hoàn thiện module.
- Supabase Local migration chưa được apply; không có remote/database/Git operation trong lượt chuẩn bị source.

Module 4 chỉ được nghiệm thu sau một đợt QA tổng hợp trên đúng working tree, gồm apply migrations tới Supabase Local, pgTAP, lint, typecheck, unit tests, build, production smoke và kiểm tra email capture trên Mailpit. Nếu có lỗi, sửa theo output QA trước khi Git.


## Module 4 — Workspace implementation handoff — 24/11/2026

### Source scope in this patch

- Workspace roles are exactly Owner, Member and Viewer. Workspace Admin is removed from role constraints, RPC authorization, UI, invitation role options and pgTAP. Platform Admin remains a separate future platform-level permission domain.
- Module 4A core migration source enforces one Owner per Workspace, Owner-only management, Member/Viewer membership changes, former Owner to Member on transfer, archive/restore and Workspace-scoped RLS/RPC.
- Module 4B invitation source adds normalized email, Member/Viewer-only invitation, SHA-256 token hash persistence, seven-day expiry, verified-email acceptance, replay protection, revoke/resend token rotation, service-role-only delivery bookkeeping and atomic invitation revocation on archive. The timestamped migration is created at apply time by the installed Supabase CLI from the checked-in template.
- UI/server actions include Workspace list/create, status tabs and scoped search, selector, detail/settings, membership role change/removal, Owner transfer, invitation create/resend/revoke/accept, archive/restore, verified-email gating and protected route response headers. Dashboard uses user-scoped membership data and does not invent fallback roles.
- Email uses Supabase Local SMTP/Mailpit for local QA and Resend REST API only when explicitly configured in production. The service-role client is server-only and limited to delivery bookkeeping.

### Migration and QA state

- Source, docs and tests are packaged as a guarded patch. Existing destination files are accepted only when their SHA-256 equals the uploaded pre-patch baseline; otherwise the apply script stops before writing.
- Apply script backs up modified files outside the repository, creates the 4B filename using `supabase migration new`, verifies post-write hashes and rolls back only paths touched by that script on failure.
- The final QA script runs Local migration apply (no reset), database lint, pgTAP, ESLint, TypeScript, Node tests, npm audit, production build and the two production-route smoke suites. It never runs Git writes or remote database commands.
- **No Module 4 tests, lint, typecheck, build, migration apply or browser interaction tests have been run during patch preparation.** They are intentionally deferred to the single final QA pass requested by the user.
- Local invitation delivery and complete authenticated user journeys still require manual acceptance against the user's Supabase Local instance and Mailpit; the smoke suite only covers unauthenticated route behavior and invitation response security headers.
- Module 4 must not be committed until the final QA pass and manual invitation/role walkthrough are successful.

### Security packaging note

The uploaded source archive contained a Supabase Local runtime environment file beneath `supabase/.temp` with local service credentials. That file was excluded from the extracted source and all outgoing patch artifacts. Do not add `supabase/.temp`, `.env*`, service-role keys, JWT secrets or database URLs to future source bundles or Git. Consider rotating the local runtime secrets if the uploaded archive is treated as exposed.
