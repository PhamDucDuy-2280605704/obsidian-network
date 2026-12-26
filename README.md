# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên, thông báo và quản trị cấp nền tảng. Ứng dụng sử dụng Next.js App Router, React, TypeScript và Supabase Hosted.

## Checkpoint repository — 26/12/2026

| Hạng mục | Trạng thái đã xác minh |
|---|---|
| GitHub `master` | `53344cba39ab5276b0c53fa976d401329b94570f` |
| Repository | `PhamDucDuy-2280605704/obsidian-network` |
| Next.js / React | `16.5.3` / `19.3.1` |
| TypeScript range | `^5` trong `package.json`; lockfile được CI master cài thành công |
| GitHub Actions trên master | PASS, run `51952478331` |
| Node tests trên master CI | 178 PASS, 0 FAIL, 2 SKIP (180 total) |
| Typecheck / ESLint | PASS trên master CI |
| `npm audit --audit-level=high` | PASS; 0 vulnerabilities tại run nêu trên |
| Build / smoke trên CI | PASS trên run `51952478331` |
| Supabase Hosted | `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002`, region `ap-southeast-2` |
| Supabase migration history | 12/12 migration trong source; mới nhất `20261224124408` |
| Public tables | 16/16 bật RLS |
| Vercel production | READY — deployment `dpl_2U1aTXwdTWCveqYHxBpFqcT7ACrt` |

Các kết quả CI là bằng chứng cho commit được chạy. Chúng không xác nhận working tree local trên máy Windows, không thay thế browser acceptance, và không chứng minh mọi nghiệp vụ production đã được nghiệm thu.

## Trạng thái các module

| # | Module | Trạng thái source | Phạm vi chính |
|---:|---|---|---|
| 1 | Public Home và Design System | Đã triển khai | Trang công khai, điều hướng, trang thông tin và hệ thống giao diện dùng chung. |
| 2 | Tài khoản và Xác thực | Đã triển khai | Đăng ký, xác minh email, đăng nhập, khôi phục mật khẩu, session, profile và self-service account deletion xác nhận qua email. |
| 3 | Dashboard | Đã triển khai | Tổng quan cá nhân, Workspace, vai trò và thông báo gần đây. |
| 4 | Workspace Management | Đã triển khai | Workspace, Owner/Member/Viewer, invitation, chuyển Owner và archive/restore. |
| 5 | In-app Notifications | Đã triển khai | Inbox cá nhân, read state, lọc, phân trang, preferences và Workspace event notifications. |
| 6 | Platform Admin | Đã triển khai | Admin Portal/session riêng, người dùng, Workspace operations, system notifications, settings và audit/access logs. |

Platform Admin là miền quyền cấp nền tảng, độc lập với Workspace Owner. Quyền đọc của Platform Admin không tự động cấp quyền mutation nghiệp vụ Workspace. User Portal và Admin Portal sử dụng session riêng.

## Công nghệ và cấu trúc

- Next.js App Router `16.5.3`, React / React DOM `19.3.1`.
- TypeScript, ESLint, Tailwind CSS 4.
- Supabase Auth, PostgreSQL 17, RLS và RPC.
- `src/app/`: routes, layouts, Server Actions và Route Handlers.
- `src/components/`: UI dùng chung và theo module.
- `src/lib/`: Supabase clients, auth guards và nghiệp vụ.
- `supabase/migrations/`: 12 migration hiện có trong source.
- `supabase/tests/`: SQL/pgTAP regression source.
- `tests/`, `scripts/`: Node/source tests, smoke và browser harness.
- `docs/`: scope, architecture, security, database, QA và handoff.

## Chạy trên Windows PowerShell

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm ci
npm run dev
```

Mở `http://localhost:3000`. Cấu hình Supabase Hosted qua `.env.local`; không cần Docker, không chạy `supabase start` và không dựng Supabase Local trong quy trình hiện tại.

## Kiểm tra

```powershell
npm test
npm run typecheck
npm run lint
npm audit --audit-level=high
npm run build
npm run test:smoke
```

Hoặc chạy tập lệnh tổng hợp:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& '.\scripts\RUN-VALIDATION.ps1'
```

`npm test` dùng Node test runner. Hai test yêu cầu PostgreSQL/Supabase Local vẫn được SKIP theo cấu hình hiện tại. Không được báo SKIP thành PASS. Các file SQL/pgTAP chỉ là test source nếu chưa được chạy trên PostgreSQL target phù hợp.

## Chất lượng và dependency

- Dependabot được cấu hình kiểm tra npm và GitHub Actions hàng tuần.
- TypeScript đang nằm trong range `^5`; không nhận major update sang TypeScript 7 trước khi Next.js ESLint toolchain hỗ trợ và CI được xác minh.
- PR Dependabot #5 tại checkpoint 26/12 có CI FAIL ở ESLint vì `typescript-eslint` không hỗ trợ TypeScript 7.1.2. Không merge PR #5 ở trạng thái đó.
- PR #2, #3 và #4 có CI success tại thời điểm kiểm tra; vẫn cần review từng diff và acceptance phù hợp trước khi merge.
- CI sau patch readiness có thêm production build và smoke test; kết quả chỉ được xác nhận sau khi workflow mới thực sự chạy.

## Hệ thống và database

- Supabase Hosted là database chính.
- Không chạy `db push`, migration apply, reset, truncate hoặc SQL write nếu chưa được cho phép rõ ràng.
- Migration source không tự chứng minh migration đã apply; đối chiếu remote migration history khi cần.
- Lệnh chỉ đọc để đối chiếu migration history trên Hosted: `npx supabase migration list --remote` (chỉ chạy khi CLI đã link đúng project).
- Không expose `SUPABASE_SERVICE_ROLE_KEY` qua `NEXT_PUBLIC_*`.
- Không đưa `.env`, `.env.local`, tokens, cookies hoặc credentials vào Git/ZIP/log.
- Không tự thay đổi RLS, grants, functions, Auth settings hay dữ liệu Hosted.

## Tài liệu checkpoint

- Phạm vi sản phẩm: `docs/PRODUCT-SCOPE.md`
- Kiến trúc logic dữ liệu: `docs/ERD.md`
- Migration inventory: `docs/DATABASE-MIGRATIONS.md`
- Test plan: `docs/TEST-PLAN.md`
- Kế hoạch nghiệm thu nghiệp vụ: `docs/QA-ACCEPTANCE-PLAN-2026-12-26.md`
- QA checkpoint: `docs/QA-REPORT-2026-12-26.md`
- Security checkpoint: `docs/SECURITY-REVIEW-2026-12-26.md`
- Stability baseline: `docs/STABILITY-BASELINE-2026-12-26.md`
- Handoff: `docs/HANDOFF-2026-12-26.md`
- Release checkpoint mới nhất: `docs/RELEASE-CHECKPOINT-2026-12-26.md`
- Chi tiết triển khai và Deployment Protection: `docs/DEPLOYMENT.md`

## Ranh giới phát hành

Vercel Production đã có deployment READY tại checkpoint 26/12/2026. Tuy nhiên, Vercel Authentication đang bật với scope Standard Protection (`all_except_custom_domains`) và danh sách domain hiện chỉ có các địa chỉ `vercel.app`; quyền truy cập công khai cho người dùng ngoài Vercel chưa được nghiệm thu. Production email, custom domain, CSP/HSTS, backup/restore drill và full business-flow acceptance vẫn cần nghiệm thu riêng.
