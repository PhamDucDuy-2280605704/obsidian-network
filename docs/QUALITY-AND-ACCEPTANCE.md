# Quality & Acceptance — OBSIDIAN NETWORK

## Final closeout — verified 28/12/2026

**Local Windows result — user-confirmed:** FIX7 completed the consolidated local validation and public Production acceptance. `ALL VALIDATION STEPS PASSED` was emitted. The run reported **316 tests / 313 PASS / 0 FAIL / 3 SKIP**; TypeScript, ESLint, dependency audit (0 vulnerabilities), Production build, local Production smoke and public Production HTTP/browser acceptance all passed. The three SKIP results are PostgreSQL suites that require Supabase Local; they remain intentionally skipped because this project uses Supabase Hosted.

**Authenticated permission matrix — user-confirmed:** **18 PASS / 0 FAIL** with four dedicated Owner/Member/Viewer/Platform Admin test identities. The temporary local Next.js Production server used `http://localhost:63156` and was stopped cleanly. This matrix is read-oriented; it did not send invitations, create/delete notifications, change workspace roles, or delete accounts. Auth sign-in did create temporary Hosted Auth sessions for the dedicated test identities.

**Static inventories — user-confirmed:** 33 Server Actions, 9 Route Handlers, no unclassified entrypoints under the current scanner rules. Initial RPC scan reported 61 callsites, including one client-side and one dynamic RPC call, and two authenticated-callable RPCs with no literal source caller. The handover branch moves the User Portal login role check to the existing server login API and makes Admin archive/restore RPC names explicit; a regression test now checks the whole repository scan for zero client/dynamic/unmatched/unreferenced findings. These branch changes require CI verification before being marked PASS.

**Live Supabase Hosted — read-only, 28/12/2026:** project `bgmyndhwlkglqrvfunsx` is `ACTIVE_HEALTHY`; Hosted history contains 14 versions through `20261228064651`. Catalog checks: 16/16 public tables have RLS; 40/40 public SECURITY DEFINER functions have empty `search_path`; 31 are executable by `authenticated`, 0 by `anon`, and 8 by `service_role`. A read-only guard-hint scan found no authenticated-callable public function without an auth/tenant helper or `auth.uid()` guard hint. This is structural evidence, not a substitute for negative authorization tests for every RPC. Advisor still lists 31 authenticated-callable SECURITY DEFINER warnings, six server-managed RLS tables without policies (INFO), and six unused-index notices (INFO). No Hosted migration, grants, RLS, Auth setting or application data were changed.

**Vercel:** Production deployment on master commit `33bedeecab966847be2c81333d756ff1ad420415` was `READY`; the queried 24-hour runtime-error window had no errors. Web Analytics remains disabled and field LCP/INP/CLS have not been measured.

**Operational gates still open:** Account Deletion destructive E2E; targeted System Notification isolation with a test send; invitation negative cases; full authenticated CSP review including Realtime/Storage; backup/restore drill into a separate recovery target; incident-response exercise; and field Web Vitals. The optional CLI logical export excludes managed Auth and Storage, so it is not a complete Supabase platform backup. Leaked Password Protection remains disabled and is unavailable on the current Supabase Free plan.

**Cập nhật:** 27/12/2026  
**Repository baseline:** branch `master`, HEAD `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`. Permission E2E và System Notification hardening đã được commit/push. GitHub Actions Quality #19 (`52067695337`) **SUCCESS**; Vercel Production deployment `dpl_HVXFwHbaowgXfdsNzZNjaBfgcQxn` **READY** trên cùng commit.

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

- `npm test`: **217 tổng / 214 PASS / 0 FAIL / 3 SKIP**; chạy duy nhất `kiem-thu/chay-toan-bo.test.mjs` và nạp đủ 45 mô-đun Node.js.
- `scripts/RUN-VALIDATION.ps1`: người dùng xác nhận **`ALL VALIDATION STEPS PASSED`** sau khi bộ kiểm thử tiếng Việt được cài đặt.
- TypeScript: **PASS**; ESLint: **PASS**; `npm audit --audit-level=high`: **0 vulnerabilities**; production build: **PASS**; local production smoke: **PASS**.
- Ba SKIP là PostgreSQL/Supabase Local integration suites cần isolated PostgreSQL target và opt-in. **SKIP không được tính là PASS**; project không dùng Supabase Local/Docker làm workflow mặc định.


### GitHub Actions và Vercel Production — commit hardening hiện tại

- GitHub `master` HEAD: `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`.
- GitHub Actions Quality #19 (`52067695337`): **SUCCESS**; CI xác nhận 10 bước build/test/audit trên commit hiện tại.
- Vercel Production deployment: `dpl_HVXFwHbaowgXfdsNzZNjaBfgcQxn` — **READY**, source commit `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`, alias `https://obsidian-network-two.vercel.app`.
- Local `npm test` sau closeout: **217 tổng / 214 PASS / 0 FAIL / 3 SKIP**; ba SKIP là PostgreSQL integration suites cần isolated target và opt-in, không được tính là PASS.
- `scripts/RUN-VALIDATION.ps1`: **PASS** trong lượt closeout này; TypeScript, ESLint, npm audit, production build và local production smoke đều hoàn tất.
- Vercel Runtime Errors: không có runtime error trong cửa sổ 24 giờ đã truy vấn.
- Production smoke là built-app smoke; HTTP/browser acceptance được ghi riêng tại mục 3–4. authenticated Workspace/Admin acceptance và mutation workflows vẫn là **NOT RUN**.

### Supabase Hosted — verified read-only status 27/12/2026

- Project `bgmyndhwlkglqrvfunsx`: `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-2`.
- Source migration filenames và Hosted migration history khớp **13/13**; version mới nhất `20261227063319_system_notification_read_markers_server_managed`.
- 16/16 public tables bật RLS; 6 server-managed RLS tables không có policies (Advisor INFO); 0 bảng có browser INSERT/UPDATE/DELETE grants.
- Read-marker ACL đã được xác minh: authenticated chỉ SELECT marker của chính mình; service_role giữ CRUD; browser write policies đã được gỡ.
- 36/36 public SECURITY DEFINER functions có empty search_path; 31 callable by authenticated, 0 callable by anon. Advisor WARN còn cần negative tests RPC theo từng function.
- Leaked Password Protection đang disabled; không tự thay Auth settings. Chi tiết tại `docs/SECURITY.md` và `docs/DATABASE-MIGRATIONS.md`.
- Không có migration đang chờ apply; closeout chỉ căn chỉnh tên file local với version đã có trong Hosted history, không apply migration.

## 3. Production HTTP acceptance — deployment 0d163e2 (người dùng xác nhận trong closeout)

**Target:** `https://obsidian-network-two.vercel.app`  
**Deployment:** `dpl_HVXFwHbaowgXfdsNzZNjaBfgcQxn`  
**Source commit:** `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`

- **PRODUCTION HTTP ACCEPTANCE PASSED.** Runner read-only xác nhận public HTML responses, canonical redirects, guest redirects tới User/Admin login, security/privacy headers và unknown-route 404.
- Chỉ thực hiện GET/read-only; không đăng nhập, submit form, gửi email hoặc ghi dữ liệu ứng dụng.

## 4. Public browser acceptance — deployment 0d163e2 (người dùng xác nhận trong closeout)

**Target:** `https://obsidian-network-two.vercel.app`  
**Deployment:** `dpl_HVXFwHbaowgXfdsNzZNjaBfgcQxn`  
**Source commit:** `0d163e2e8396e39e7b19e0ef8be38a726f2564bc`

- **BROWSER ACCEPTANCE PASSED for public pages and tested viewports.** 8 public/auth pages tại 390px, 768px và 1440px: **24/24 PASS**, không horizontal overflow.
- Keyboard skip link nhận focus và chuyển focus tới main content.
- CSP Report-Only browser events: **0**; đây là diagnostic output, không phải CSP enforcement. Không bật enforcement chỉ dựa trên một phiên kiểm thử.
- Phạm vi public/auth acceptance không phải toàn bộ Workspace/Admin authenticated screens; authenticated screens, negative authorization, realtime/storage và business mutations vẫn là **NOT RUN**.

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
