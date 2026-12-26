# OBSIDIAN NETWORK

OBSIDIAN NETWORK là nền tảng quản lý Workspace, thành viên, thông báo và quản trị cấp nền tảng. Ứng dụng sử dụng Next.js App Router, React, TypeScript và Supabase Hosted.

## Checkpoint repository — 26/12/2026

| Hạng mục | Trạng thái đã xác minh |
|---|---|
| GitHub `master` | `97fd845ba0072b4a4dc256b906ed9c29673a4886` |
| Commit gần nhất | `Hoàn thiện accessibility, CSP Report-Only và tài liệu phát hành` |
| GitHub Actions Quality | **SUCCESS**, run `51957807857` (run 11) |
| Node tests | 183 tổng, 181 PASS, 0 FAIL, 2 SKIP |
| TypeScript / ESLint | PASS |
| `npm audit --audit-level=high` | PASS, 0 vulnerabilities |
| Production build / smoke | PASS |
| Vercel Production | **READY**, deployment `dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa` |
| Public homepage | Người dùng xác nhận mở được trong cửa sổ ẩn danh, không cần đăng nhập Vercel (26/12) |
| Vercel SSO | Chỉ áp dụng Preview; Production không bị SSO bảo vệ |
| Supabase Hosted | `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002`, region `ap-southeast-2` |
| Supabase organization plan | Free |
| Public tables | 16/16 bật RLS (checkpoint gần nhất) |

CI evidence: <https://github.com/PhamDucDuy-2280605704/obsidian-network/actions/runs/51957807857>
Commit: <https://github.com/PhamDucDuy-2280605704/obsidian-network/commit/97fd845ba0072b4a4dc256b906ed9c29673a4886>
Production: <https://obsidian-network-two.vercel.app>

Các kết quả CI là bằng chứng cho commit được chạy. Chúng không xác nhận working tree local trên máy Windows, không thay thế acceptance toàn bộ user journeys và không chứng minh các luồng email/mutation production đã được nghiệm thu.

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
- `supabase/migrations/`: migration source.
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

`npm test` dùng Node test runner. Hai test yêu cầu PostgreSQL/Supabase Local vẫn được SKIP theo cấu hình hiện tại; không được báo SKIP thành PASS. Các file SQL/pgTAP chỉ là test source nếu chưa được chạy trên PostgreSQL target phù hợp.

## Chất lượng và dependency

- GitHub Actions Quality run 11: 183 tổng, 181 PASS, 0 FAIL, 2 SKIP; TypeScript, ESLint, audit, build và smoke đều PASS. Hai test SKIP yêu cầu PostgreSQL/Supabase Local.
- `npm ci` phát cảnh báo peer dependency do một số plugin ESLint khai báo peer range đến ESLint 9 trong khi project đang dùng ESLint 10. Lệnh cài đặt và ESLint hiện vẫn PASS; theo dõi tương thích toolchain, không tự động ép hoặc nâng dependency chỉ để xóa warning.
- Dependabot được cấu hình kiểm tra npm và GitHub Actions hàng tuần.
- TypeScript đang nằm trong range `^5`; không nhận major update sang TypeScript 7 trước khi Next.js ESLint toolchain hỗ trợ và CI được xác minh.

## Hệ thống và database

- Supabase Hosted là database chính.
- Không chạy `db push`, migration apply, reset, truncate hoặc SQL write nếu chưa được cho phép rõ ràng.
- Migration source không tự chứng minh migration đã apply; đối chiếu remote migration history khi cần.
- Đối chiếu lịch sử migration trên Supabase Hosted (chỉ đọc): `supabase migration list --remote`. Lệnh này liệt kê trạng thái remote, không áp dụng migration hay thay đổi database.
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

Production homepage đã được người dùng xác nhận mở trong cửa sổ ẩn danh mà không cần tài khoản Vercel. Vercel SSO hiện chỉ bảo vệ Preview. Các route nội bộ như `/overview`, `/profile`, `/workspace` và `/notifications` vẫn yêu cầu đăng nhập tài khoản Obsidian; không tắt xác thực ứng dụng để làm trang chủ công khai.

Production release commit `97fd845` đã đưa Skip to content và CSP Report-Only baseline lên Production. CI source regression kiểm tra link bỏ qua và main landmark; HTML Production của trang chủ và trang đăng nhập cũng đã được kiểm tra thấy link cùng đích `main#main-content`. Đây chưa phải nghiệm thu bàn phím trên mọi route/viewport. CSP vẫn chỉ ở chế độ Report-Only, không chặn tài nguyên và chưa có endpoint thu thập báo cáo tập trung; việc rà soát vi phạm trong DevTools vẫn cần thực hiện.

Các luồng invitation email thật, system notification mutation, account deletion destructive, responsive/accessibility toàn bộ route, CSP enforcement/report collection, backup/restore drill và incident response vẫn cần acceptance riêng. Xem `docs/QA-ACCEPTANCE-PLAN-2026-12-26.md` và `docs/RELEASE-CHECKPOINT-2026-12-26.md`.
