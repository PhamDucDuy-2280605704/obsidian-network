# Quality & Acceptance — OBSIDIAN NETWORK

**Cập nhật:** 27/12/2026  
**Repository baseline:** branch `master`, HEAD `09fccb7781b05902109a6210fc9d34494611e1b1`. Cleanup hiện là thay đổi local chưa commit; không nhầm working tree đã dọn với source Production đang deploy.

## 1. Bộ lệnh chuẩn

Trên Windows PowerShell:

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
Set-ExecutionPolicy -Scope Process Bypass -Force
& '.\scripts\RUN-VALIDATION.ps1'
```

`RUN-VALIDATION.ps1` chạy theo thứ tự: `npm test` → TypeScript → ESLint → `npm audit --audit-level=high` → production build → local production smoke. Script dừng ở bước lỗi đầu tiên.
Lệnh `npm test` chỉ gọi `kiem-thu/chay-toan-bo.test.mjs`, file này nạp toàn bộ các mô-đun kiểm thử Node.js trong một lần chạy.

Sau khi thay đổi route, Proxy, security headers, public UI hoặc redirect, chạy thêm:

```powershell
npm run test:production
```

Lệnh tổng hợp chạy HTTP acceptance rồi browser acceptance để nghiệm thu public Production acceptance. Hai script chỉ GET/read-only; không đăng nhập, submit form, gửi email hoặc ghi dữ liệu ứng dụng.

Có thể chạy riêng:

```powershell
npm run test:production:http
npm run test:production:browser
```

Đổi target bằng `OBSIDIAN_BASE_URL` khi đã duyệt host. Không dùng Preview/protected URL nếu chưa có access path phù hợp.

## 2. Trạng thái sau khi gộp repository

### Local validation trên working tree đã dọn

- Node test runner: **212 tổng / 209 PASS / 0 FAIL / 3 SKIP**.
- TypeScript `tsc --noEmit`: **PASS**.
- ESLint: **PASS**.
- Ba SKIP đều là PostgreSQL/Supabase Local integration suites; chỉ chạy opt-in khi có PostgreSQL test target phù hợp. `SKIP` không được tính là PASS.
- `kiem-thu/duong-dan-quay-lai.test.mjs` đã được chỉnh để transpile helper TypeScript qua TypeScript compiler, không còn SKIP phụ thuộc vào Node runtime type stripping.
- Local validation evidence từ người dùng ở lần trước: `ALL VALIDATION STEPS PASSED`; sau cleanup cần chạy lại lệnh chuẩn để xác nhận snapshot mới.

**Chưa xác nhận lại trên máy Windows sau cleanup:** `npm audit`, production build, local production smoke và cả `RUN-VALIDATION.ps1`. Build thử trong môi trường kiểm tra archive không chạy được vì thiếu optional package `@next/swc-linux-x64-gnu` và môi trường không truy cập được npm registry; đây là giới hạn môi trường kiểm tra, không phải kết quả build của Windows. Cần chạy lệnh chuẩn ở mục 1 sau khi áp dụng cleanup.

### GitHub Actions và Vercel Production — trạng thái của baseline hiện deploy

- GitHub `master` HEAD: `09fccb7781b05902109a6210fc9d34494611e1b1`.
- Quality run #16 (`51999353706`): **SUCCESS**; locked install, unit/source tests, TypeScript, ESLint, dependency audit, production build và smoke đều PASS.
- Vercel Production deployment: `dpl_9qXuaeQFdFnHbN8bctzFGgNwsAFC` — **READY**, source commit `09fccb7`.
- Domain: `https://obsidian-network-two.vercel.app`.
- Vercel SSO protection chỉ áp dụng Preview; password protection và trusted IP protection đang tắt.
- Đây là trạng thái GitHub/Vercel được kiểm tra read-only cho baseline đã deploy. Nó chưa chạy trên các thay đổi cleanup local chưa commit; sau commit/push cần kiểm tra CI và deployment mới.

### Supabase Hosted — trạng thái read-only gần nhất

- Project `bgmyndhwlkglqrvfunsx`: `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-2`.
- Source migrations và Hosted migration history khớp **12/12**; latest `20261224124408`.
- 16/16 public tables bật RLS.
- Chi tiết SECURITY DEFINER, grants và Advisor findings chỉ có tại `docs/SECURITY.md`; migration details chỉ có tại `docs/DATABASE-MIGRATIONS.md`.
- Không apply migration, DDL, DML, grants, RLS, Auth settings hoặc thay đổi dữ liệu Hosted trong lần rà soát này.

## 3. Production HTTP acceptance — output do người dùng xác nhận trước cleanup

Target: `https://obsidian-network-two.vercel.app`.

Các route public/auth trả HTML 200; security headers và CSP Report-Only directives PASS; canonical redirects `/dashboard` → `/overview`, `/account/profile` → `/profile` PASS; protected routes `/overview`, `/profile`, `/workspace`, `/workspaces`, `/notifications`, `/account/deletion-request` chuyển guest về `/login`; `/admin/notifications` chuyển về `/admin/login`; invitation invalid-short-token chuyển về `/login`; invitation privacy/cache/index headers PASS; unknown route trả 404.

Kết quả người dùng cung cấp: `PRODUCTION HTTP ACCEPTANCE PASSED`.

## 4. Public browser acceptance — output do người dùng xác nhận trước cleanup

- 8 public/auth pages tại 390px, 768px và 1440px: **24/24 PASS**, không horizontal overflow.
- Keyboard: skip link nhận focus và đưa focus tới main content.
- CSP Report-Only browser events: 0 trên các trang và phiên đã thử.
- Không đăng nhập và không thay đổi dữ liệu.

Kết quả người dùng cung cấp: `BROWSER ACCEPTANCE PASSED for public pages and tested viewports`.

**Giới hạn:** chỉ phủ 8 public/auth pages; không phải toàn bộ Workspace/Admin authenticated screens và không chứng minh các màn hình authenticated đã được browser-test. CSP events bằng 0 không có nghĩa CSP enforcement đã bật hoặc toàn bộ route không có violation. Các script nghiệm thu được chỉnh/gộp trong cleanup nên phải chạy lại sau khi áp dụng để xác nhận phiên bản tooling mới.

## 5. Các luồng đã xác nhận ngoài source tests

- SMTP verify-only: người dùng xác nhận TLS/authentication PASS; verify-only không gửi email.
- Workspace Invitation bình thường: người dùng xác nhận email thử nghiệm đến inbox, người nhận accept thành công và xuất hiện trong Workspace với role Member.
- Các bước trên không xác nhận negative invitation/security cases.

## 6. Acceptance cần test riêng — hiện NOT RUN

| Hạng mục | Trạng thái | Điều kiện |
|---|---|---|
| Wrong-email / unverified / expired / revoked / replay / resend-token rotation invitation | NOT RUN trên isolated PostgreSQL target | Test identities/inbox riêng, PostgreSQL target đúng schema |
| System Notifications recipient isolation | NOT RUN | Admin test account + hai User test accounts; targeted notification, không broadcast |
| Account Deletion end-to-end | NOT RUN | Disposable Auth test account và destructive approval rõ ràng |
| PostgreSQL/pgTAP full suite | NOT RUN | Supabase Local/PostgreSQL isolated target; không chạy Hosted |
| Workspace/Admin authenticated browser acceptance | NOT RUN | Test accounts Owner/Member/Viewer/Admin riêng biệt |
| CSP violation review toàn bộ luồng | NOT RUN | DevTools trên Auth, User, Admin, Realtime/Storage; Report-Only chưa enforce |
| Backup/restore drill | NOT RUN | Restore vào target tách biệt, không restore đè Production |
| Incident response exercise | NOT RUN | Runbook, owner, recovery target và evidence đã duyệt |
| Performance metrics LCP/INP/CLS | NOT MEASURED | Browser profiler/field metrics; không suy ra từ build/smoke |

### System Notifications

Khi được duyệt, dùng Platform Admin test account và hai User test accounts:
1. Gửi một notification targeted tới User A.
2. Xác nhận User A thấy và mark read.
3. Xác nhận User B không thấy.
4. Admin xóa đúng notification test; kiểm tra read-marker cascade và audit.
5. Không broadcast thử nghiệm tới người dùng thật.

### Account Deletion

Chỉ dùng tài khoản thử nghiệm Auth disposable không có dữ liệu cần giữ. Kiểm tra email confirmation, expiry, cooldown, wrong/replay. POST confirmation sẽ xóa Auth user vĩnh viễn. Không dùng tài khoản chính, Owner hoặc Platform Admin cuối cùng.

### PostgreSQL tests

Các file `supabase/tests/*.sql` chỉ chạy với PostgreSQL test target riêng đã được duyệt. Runner opt-in và SKIP khi thiếu target. Không chạy `supabase/tests/*.sql` lên Supabase Hosted, kể cả khi test có `BEGIN/ROLLBACK`; function, trigger, lock hoặc side effects có thể vượt phạm vi transaction dự kiến. Supabase Local/Docker không phải workflow mặc định của dự án hiện tại.

## 7. Quy tắc ghi kết quả

- `PASS`: output thật của đúng test và target.
- `FAIL`: test đã chạy và thất bại.
- `SKIP`: runner bỏ qua theo cấu hình; SKIP không được tính là PASS.
- `NOT RUN`: chưa chạy hoặc thiếu target/tài khoản/approval.
- `NOT VERIFIED`: chưa có bằng chứng kiểm tra phù hợp.
- Ghi ngày, commit/working tree, branch, environment, browser/OS/viewport và target.
- Không ghi password, token raw, cookie, service-role key, SMTP credentials hoặc confirmation URL.
- CI/source assertions không thay thế business-flow acceptance thực tế.

## 8. Exit criteria

Một thay đổi source sẵn sàng review khi full local validation PASS và diff không có artifact/secret. Production public acceptance chỉ đánh dấu PASS khi đúng hai script chạy thành công trên target được duyệt. Mutation/destructive gates chỉ hoàn tất với test accounts và approval phù hợp.

Không gọi toàn bộ sản phẩm là “fully production accepted” nếu các mục ở mục 6 còn NOT RUN.
