> **Current audit — 01/01/2027 (read-only):** GitHub `master` HEAD is `a47bcad40513b5d80b59688b70c0dd0e837da702`. GitHub Actions Quality #29 (`53060540955`): **SUCCESS**; all 10 CI steps completed, including unit/source tests, TypeScript, ESLint, `npm audit --audit-level=moderate`, production build and smoke test.
>
> **Vercel Production:** deployment `dpl_Gs8aRo4xcU5dQU3BACySGRgEQt48` is **READY**, built from the same `master` commit `a47bcad40513b5d80b59688b70c0dd0e837da702`. Production aliases include `https://obsidian-network-two.vercel.app`; runtime error query for the latest 24 hours returned **no runtime errors**.
>
> **Supabase Hosted:** `ACTIVE_HEALTHY`; **18/18** source migrations are applied through `20261231234246_projects_tasks_and_account_deletion_fk_indexes`; **18/18** public tables have RLS. The seven supporting FK indexes are present and Performance Advisor no longer reports `unindexed_foreign_keys`. Catalog checks found no direct table `SELECT` for `anon` and no direct table `INSERT`/`UPDATE`/`DELETE` for `authenticated`.
>
> **Security snapshot:** 49/49 public `SECURITY DEFINER` functions pin an empty `search_path`; 40 are executable by `authenticated`, 0 by `anon`, and 8 by `service_role`. Keep per-function authorization guards and do not bulk-revoke EXECUTE. Six no-policy tables are server-managed with no browser table privileges. Thirteen `unused_index` INFO findings are workload snapshots, not instructions to drop indexes. Leaked Password Protection remains unavailable on the current Supabase Free plan; no upgrade was made.
>
> **Windows final closeout — 01/01/2027:** `npm test` completed with **346 total / 341 PASS / 0 FAIL / 5 SKIP**. TypeScript, ESLint, moderate-severity dependency audit (**0 vulnerabilities**), production build, local smoke, Production HTTP/browser GET-only acceptance and static source-security reports all passed. The installer retained backup at `D:\Dowloads\obsidian-network-final-release-backup-20270101-071027` and reports at `D:\Dowloads\obsidian-network-final-release-reports-20270101-071027`.
>
> Authenticated permission matrix: **18 PASS / 0 FAIL** (read-only) across Owner, Member, Viewer and Platform Admin contexts; 23 authenticated page navigations; authenticated CSP Report-Only observed **0 violations**. Responsive/accessibility smoke passed on **22 pages x 5 widths**. These checks do not execute destructive business flows.
>
> **Five SKIP are not PASS:** two installer-source tests are skipped by the ordinary aggregate runner when the temporary installer source is not exposed; three PostgreSQL Local integration tests require an isolated Supabase Local/PostgreSQL target and `OBSIDIAN_PG_TEST_LOCAL=1`.
>
> **Still NOT RUN:** PostgreSQL/pgTAP suites on a dedicated isolated target; destructive Account Deletion E2E; two-user targeted System Notification recipient-isolation test; full manual CSP review; Backup/restore drill to a separate target; field Web Vitals (LCP/INP/CLS). Keep these as explicit release gates. **SKIP is not PASS.**
<!-- CLOSEOUT-BATCH-07-2026-12-30 -->
# Quality & Acceptance — OBSIDIAN NETWORK

## Final closeout — verified 28/12/2026

- Current GitHub `master` commit: `33bedeecab966847be2c81333d756ff1ad420415`; GitHub Actions Quality run `52241295461`: **SUCCESS**.
- Vercel Production deployment `dpl_3pTQdc1mp2P7toLZSWT36GLEf6p9`: **READY**, source commit `33bedeecab966847be2c81333d756ff1ad420415`; runtime error scan (24h): no errors.
- User confirmed local Windows `RUN-VALIDATION.ps1`: **ALL VALIDATION STEPS PASSED** after Batch 13 v1.0.4 FIX4.
- Supabase Hosted: `ACTIVE_HEALTHY`, Free plan, PostgreSQL 17.12, 14 migration versions through `20261228064651_account_deletion_atomic_claim` (verified in Hosted history). Source migration filename is aligned by this closeout installer.
- Catalog read-only snapshot: 16/16 public tables have RLS; 40 public `SECURITY DEFINER` functions have empty `search_path`; 31 are executable by `authenticated`, 0 by `anon`, 8 by `service_role`. Two Admin read RPCs without a direct auth-token pattern call `private.require_platform_admin()`, which checks `auth.uid()` against the Platform Admin registry. These are evidence points, not a substitute for negative tests.
- Supabase Security Advisor: 31 authenticated-callable functions still show WARN; six no-policy RLS tables and six unused indexes are informational. No grants/RLS/functions were changed. Leaked Password Protection cannot be enabled on the current Free plan.
- Vercel Web Analytics is disabled; field LCP/INP/CLS are **NOT MEASURED**. No analytics collection was enabled.
- Free plan has no automatic daily Supabase backups. The manual CLI logical export script is prepared but not executed; its three files cover supported application schemas/data only and exclude managed Auth users/sessions/MFA and Storage metadata/object binaries. No full-platform backup or restore has been verified; managed Auth/Storage protection and a separate-target restore drill remain **NOT RUN**.
- Account Deletion, targeted System Notifications, negative Invitation cases, authenticated Owner/Member/Viewer/Admin browser tests and authenticated CSP review remain **NOT RUN** because dedicated test identities/inboxes and explicit destructive/test scope were not available to this closeout.
- Sections below dated 27/12/2026 are retained as historical evidence for the earlier commit; use this addendum and `docs/FINAL-CLOSEOUT-RUNBOOK.md` as the current status.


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
## UI/UX Batch 01 — 29/12/2026

- Baseline source: branch `master`, commit `b3b2b80eca7938fbdcc20238b9ab4dc08230c414`.
- UI/UX Batch 01 đã được cài từ ZIP với baseline/blob checks và backup trước khi ghi.
- `git diff --check` cho toàn bộ file thuộc batch: **PASS**.
- `scripts/RUN-VALIDATION.ps1`: **PASS**; full validation đã hoàn tất các bước npm test, TypeScript, ESLint, dependency audit, production build và local production smoke. Installer log tại `D:\Dowloads\obsidian-ui-ux-install-<timestamp>.log` giữ output chi tiết.
- Authenticated Workspace/Admin browser acceptance: **NOT RUN**; batch không sử dụng tài khoản Production và không tự tạo test accounts.
- Performance LCP/INP/CLS: **NOT MEASURED**; chưa có số đo browser/field metrics trong lượt validation này.
- Production HTTP/browser acceptance, Supabase Hosted, Vercel configuration và deployment: **NOT RUN / không thay đổi**.

Đây là bằng chứng validation source/local của batch, không phải xác nhận toàn bộ sản phẩm đã Fully Production Accepted.


## Workspace Management — member & invitation safeguards

- Workspace destructive controls now require explicit confirmation in both the rendered form and the corresponding Server Action before the existing membership/invitation RPC is called. The covered operations are member removal, invitation resend (token rotation) and invitation revoke.
- Invitation lifecycle and delivery states are presented with Vietnamese labels. Provider acceptance is not described as proof of inbox delivery; delivery error codes remain mapped to sanitized descriptions.
- Local Windows validation: **ALL VALIDATION STEPS PASSED**. The detailed per-step output and exact Node test counts are preserved in the installer log for this working-tree run.
- The five opt-in PostgreSQL Local integration tests remain `SKIP`, not PASS. Authenticated Owner/Member/Viewer browser acceptance remains `NOT RUN`; no live membership mutation or invitation email was initiated by this patch installer.
- No Supabase Hosted schema/data/RLS/grants/RPC/Auth changes, no Vercel settings/deployment changes, no dependency changes and no Production acceptance run were performed.

## Local update — Notifications Batch 03

- The User Portal notification center now has an explicit System filter alongside All, Unread, Read, Invitations, Workspace and Security filters. The System filter suppresses the Workspace feed; category filters no longer imply that System announcements belong to a Workspace category.
- Unread summary separates Workspace and System counts. The bulk-read control is explicitly labelled for Workspace notifications only; System notices continue to be marked read through the existing recipient-scoped `mark_my_system_notification_read` RPC.
- Mark-read and Workspace bulk-read actions preserve the selected filter through a strict allowlist; arbitrary return URLs are not accepted.
- System notice listing uses the existing RPC with its documented maximum of 100 recent rows per request. No migration, table grant, RLS policy, RPC definition, Supabase Hosted setting or Production data was changed by this batch.
- Local source and full validation status is recorded by the Windows installer log after the user runs it. Live recipient-isolation acceptance with dedicated Admin/User test accounts remains **NOT RUN**; no broadcast test was sent to real users.

## Dashboard Batch 04 — tổng hợp unread từ hai inbox (29/12/2026)

- Dashboard gọi `count_my_unread_notifications()` và `count_my_unread_system_notifications()` bằng User-scoped server client sau khi xác thực `auth.getUser()`; hai truy vấn độc lập chạy song song cùng dữ liệu Dashboard hiện có.
- Giao diện hiển thị tổng số chưa đọc và số riêng của Workspace / System Notifications. Nếu một nguồn lỗi hoặc không trả về số hợp lệ, tổng hiển thị trạng thái chưa tải được thay vì cộng thiếu.
- Regression test mở rộng tại `kiem-thu/tong-quan.test.mjs`; kiểm tra xác thực trước truy vấn, cả hai RPC, tổng fail-closed và phân tách số liệu.
- Cập nhật đặc tả trong `docs/NOTIFICATIONS.md`. Không thêm bảng/RPC/migration/grant/RLS, không gọi service-role, không gửi email/thông báo, không xóa Auth user và không thay đổi Supabase Hosted hoặc Vercel.
- Local full validation được ghi nhận bên dưới chỉ sau khi installer chạy đủ sáu bước thành công. Dashboard authenticated browser acceptance với tài khoản riêng vẫn là gate độc lập; không suy ra PASS từ source tests hoặc local smoke.

## Account Batch 05 — thống nhất giới hạn tên hiển thị Unicode (29/12/2026)

- Đăng ký và Hồ sơ dùng chung `DisplayNameInput`: hiển thị bộ đếm 80 code point Unicode và giới hạn nhập theo cùng quy tắc, kể cả ký tự ngoài BMP/emoji. Component tôn trọng composition events để không cắt nội dung khi IME đang ghép ký tự.
- Helper thuần `src/lib/account/display-name.ts` cung cấp quy tắc normalize/count/limit dùng trong AuthForm và bộ nhập liệu; `updateProfileAction` giữ guard code-point trực tiếp `Array.from(displayName).length > 80` hiện có và chuẩn hóa tên trước khi ghi profile. Cả AuthForm và Server Action vẫn tự validate, không dựa vào HTML maxlength.
- Regression test mở rộng trong `kiem-thu/xac-thuc-co-ban.test.mjs`, chạy helper thực tế qua TypeScript transpilation; kiểm tra 80/81 emoji, trimming, empty input, component/accessibility và cả ba call sites.
- Không sửa schema/migration/RLS/grants/Auth settings; không gửi email, không tạo user, không thực hiện Account Deletion và không thay đổi Supabase Hosted/Vercel.
- Full validation trên máy local: **PASS** — QA section này chỉ được append sau khi `RUN-VALIDATION.ps1` trả exit code 0 và xuất marker `ALL VALIDATION STEPS PASSED`; log cài đặt lưu theo timestamp trong `D:\Dowloads`. Account Deletion E2E và authenticated browser acceptance vẫn là gate độc lập, không được suy ra PASS từ source tests.

## Platform Admin Batch 06 — trình bày nhật ký hoạt động an toàn, dễ đọc (29/12/2026)

- Trang tổng quan Admin và Nhật ký quản trị hiển thị nhãn tiếng Việt cho các mã hành động đã biết; mã không được nhận diện dùng nhãn tổng quát, không echo mã thô ra giao diện.
- UUID actor/target không được hiển thị trực tiếp trong hai màn hình hoạt động; thay bằng nhãn vai trò và dấu hiệu có tài khoản liên quan.
- Metadata thô không còn được render bằng JSON.stringify. Tóm tắt chỉ cho phép khóa cấu hình khớp allow-list và error code an toàn; token, UUID, email domain và dữ liệu tùy ý không hiển thị.
- Regression test trong `kiem-thu/bao-ve-nhat-ky-quan-tri.test.mjs` kiểm tra helper chạy thực tế, nhãn cho action đã biết/không biết, actor/target, allow-list metadata và không render JSON/UUID trực tiếp.
- Không đổi Admin authorization, Server Actions, service-role access, database/RPC/RLS/grants/migrations, dữ liệu Audit gốc hoặc retention. Không sửa/xóa/sinh log trên Supabase Hosted; không thay đổi Production/Vercel.
- Clone sạch đúng baseline `b3b2b80eca7938fbdcc20238b9ab4dc08230c414`: ba nhóm test Admin 18/18 PASS; full validation **PASS** — 319 tests, 314 PASS, 0 FAIL, 5 SKIP; typecheck, lint (0 warnings), npm audit (0 vulnerabilities), production build, smoke và `git diff --check` đều PASS. Các test SKIP yêu cầu Supabase Local / môi trường acceptance riêng.
- Windows PowerShell 5.1 parser không có trong môi trường đóng gói, ghi nhận `NOT RUN`; Installer được giữ cấu trúc từ batch đã chạy được trên Windows và sẽ preflight/rollback tại máy local.
- Đây là bằng chứng automated validation trên clone cô lập, không phải xác nhận manual authenticated Admin browser acceptance; gate này vẫn độc lập.
