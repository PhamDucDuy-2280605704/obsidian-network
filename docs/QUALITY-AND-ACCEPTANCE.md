# Quality & Acceptance — OBSIDIAN NETWORK

**Cập nhật:** 27/12/2026  
**Repository baseline:** branch `master`, HEAD `f5a8e984ef35c9dfaedf83f8677bde8c5e3e9f5e`. Cleanup repository và bộ kiểm thử tiếng Việt đã được commit/push. GitHub Actions Quality #17, Vercel Production deployment và nghiệm thu HTTP/browser public đều đã PASS/READY trên alias của commit này; giới hạn acceptance được ghi rõ bên dưới.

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

### Local validation trên Windows — người dùng xác nhận sau khi cập nhật bộ kiểm thử

- `npm test`: **212 tổng / 209 PASS / 0 FAIL / 3 SKIP**; chạy duy nhất `kiem-thu/chay-toan-bo.test.mjs` và nạp đủ 45 mô-đun Node.js.
- `scripts/RUN-VALIDATION.ps1`: người dùng xác nhận **`ALL VALIDATION STEPS PASSED`** sau khi bộ kiểm thử tiếng Việt được cài đặt.
- TypeScript: **PASS**; ESLint: **PASS**; `npm audit --audit-level=high`: **0 vulnerabilities**; production build: **PASS**; local production smoke: **PASS**.
- Ba SKIP là PostgreSQL/Supabase Local integration suites cần isolated PostgreSQL target và opt-in. **SKIP không được tính là PASS**; project không dùng Supabase Local/Docker làm workflow mặc định.
- Backup bộ kiểm thử tiếng Việt do installer tạo tại `D:\Dowloads\obsidian-network-test-suite-backup-2026-12-26T21-08-45-185Z`.

### GitHub Actions và Vercel Production — commit cleanup hiện tại

- GitHub `master` HEAD: `f5a8e984ef35c9dfaedf83f8677bde8c5e3e9f5e`.
- Quality run #17 (`52009217634`): **SUCCESS**; job duy nhất hoàn tất cả 10 bước kiểm tra chính: dependency install, Node tests, TypeScript, ESLint, dependency audit, production build và smoke.
- Vercel Production deployment: `dpl_DNYdjcaj9bF5sPsnTVJVkgpLQSwX` — **READY**, source commit `f5a8e984ef35c9dfaedf83f8677bde8c5e3e9f5e`.
- Alias Production: `https://obsidian-network-two.vercel.app`; deployment mới đã gắn alias thành công, không có alias error.
- Production HTTP acceptance: **PASS** trên alias của deployment mới; kết quả do người dùng chạy và xác nhận sau push.
- Public browser acceptance: **PASS** trên cùng alias; 24/24 lượt kiểm tra public/auth ở ba viewport, không tràn ngang; keyboard skip-link PASS; CSP Report-Only browser events: 0.
- public Production acceptance (HTTP + browser public scope): **PASS**; authenticated Workspace/Admin acceptance vẫn là **NOT RUN**.
- Phạm vi trên chỉ xác nhận public/auth pages, security headers, guest redirects và browser layout/keyboard. Không phải toàn bộ Workspace/Admin authenticated screens hoặc mutation nghiệp vụ.

### Supabase Hosted — trạng thái read-only gần nhất

- Project `bgmyndhwlkglqrvfunsx`: `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-2`.
- Source migrations và Hosted migration history khớp **12/12**; latest `20261224124408`.
- 16/16 public tables bật RLS.
- Chi tiết SECURITY DEFINER, grants và Advisor findings chỉ có tại `docs/SECURITY.md`; migration details chỉ có tại `docs/DATABASE-MIGRATIONS.md`.
- Không apply migration, DDL, DML, grants, RLS, Auth settings hoặc thay đổi dữ liệu Hosted trong lần rà soát này.

## 3. Production HTTP acceptance — deployment f5a8e98 (người dùng xác nhận sau push)

**Target:** `https://obsidian-network-two.vercel.app`  
**Deployment:** `dpl_DNYdjcaj9bF5sPsnTVJVkgpLQSwX`  
**Source commit:** `f5a8e984ef35c9dfaedf83f8677bde8c5e3e9f5e`

Kết quả người dùng cung cấp sau deployment mới:

- Trang chủ, login, register, recovery, reset password, verify email, privacy policy và terms of use trả HTTP 200 HTML.
- Skip link và main-content target có mặt; global security headers và CSP Report-Only directives PASS.
- Canonical redirects: `/dashboard` → `/overview`; `/account/profile` → `/profile`; `/workspaces` → `/workspace`.
- Guest được chuyển về login đúng cách tại `/overview`, `/profile`, `/workspace`, `/workspaces`, `/notifications`, `/account/deletion-request` và invitation accept với token không hợp lệ.
- `/admin/notifications` chuyển guest về `/admin/login`.
- Invitation accept route có privacy/cache/index headers; unknown route trả 404.

Kết quả: **`PRODUCTION HTTP ACCEPTANCE PASSED`**.

Runner chỉ thực hiện GET/read-only; không đăng nhập, submit form, gửi email hoặc ghi dữ liệu ứng dụng.

## 4. Public browser acceptance — deployment f5a8e98 (người dùng xác nhận sau push)

**Target:** `https://obsidian-network-two.vercel.app`  
**Deployment:** `dpl_DNYdjcaj9bF5sPsnTVJVkgpLQSwX`  
**Source commit:** `f5a8e984ef35c9dfaedf83f8677bde8c5e3e9f5e`

- 8 public/auth pages tại 390px, 768px và 1440px: **24/24 PASS**, không horizontal overflow.
- Keyboard: skip link nhận focus và chuyển focus tới main content.
- CSP Report-Only browser events: 0 trong phiên kiểm thử; đây là diagnostic output, không phải CSP enforcement.
- Không đăng nhập và không thay đổi dữ liệu.

Kết quả: **`BROWSER ACCEPTANCE PASSED for public pages and tested viewports`**.

**Giới hạn:** chỉ phủ 8 public/auth pages; không phải toàn bộ Workspace/Admin authenticated screens và không xác nhận mutation nghiệp vụ. CSP events bằng 0 không có nghĩa CSP enforcement đã bật hoặc mọi route đều không có violation.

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
