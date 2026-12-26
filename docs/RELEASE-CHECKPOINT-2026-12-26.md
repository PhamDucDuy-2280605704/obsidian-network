# Cập nhật trạng thái release — 26/12/2026

## GitHub và CI

- Repository: `PhamDucDuy-2280605704/obsidian-network`.
- Branch: `master`.
- Latest commit: `97fd845ba0072b4a4dc256b906ed9c29673a4886` — `Hoàn thiện accessibility, CSP Report-Only và tài liệu phát hành`.
- GitHub Actions Quality run `51957807857` (run 11): **SUCCESS**.
- Node tests: **183 tổng**, **181 PASS**, **0 FAIL**, **2 SKIP**. Hai test SKIP yêu cầu PostgreSQL/Supabase Local; không tính là PASS.
- TypeScript typecheck: PASS.
- ESLint: PASS.
- `npm audit --audit-level=high`: PASS, 0 vulnerabilities tại run trên.
- Production build: PASS.
- Production smoke test: PASS. Homepage, login/register/recovery/verify/legal pages trả 200; route cần session chuyển về `/login`; route không tồn tại trả 404.
- `npm ci` có peer dependency warnings vì một số ESLint plugins khai báo peer range đến ESLint 9 trong khi project dùng ESLint 10. Lệnh cài và lint vẫn PASS; đây là tech debt không chặn run này.

CI job: <https://github.com/PhamDucDuy-2280605704/obsidian-network/actions/runs/51957807857>
Commit: <https://github.com/PhamDucDuy-2280605704/obsidian-network/commit/97fd845ba0072b4a4dc256b906ed9c29673a4886>

## Vercel Production — public homepage confirmed

- Project: `obsidian-network`.
- Deployment: `dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa`.
- State: **READY**; target `production`.
- Source: `master` / commit `97fd845ba0072b4a4dc256b906ed9c29673a4886`.
- Production aliases: `https://obsidian-network-two.vercel.app` và `https://obsidian-network-git-master-phamducduy.vercel.app`.
- `ssoProtection.enabled = true`, `deploymentType = preview`.
- `passwordProtection.enabled = false`; `trustedIps.enabled = false`.
- Người dùng đã tự kiểm tra homepage trong cửa sổ ẩn danh và xác nhận mở được, không yêu cầu đăng nhập Vercel.

**Kết luận:** Production homepage có thể truy cập công khai theo cấu hình Vercel đã đọc lại và browser check do người dùng xác nhận. Preview vẫn giữ SSO. Các route nội bộ Obsidian vẫn giữ login/authentication riêng; không gỡ lớp xác thực ứng dụng.

Deployment detail: <https://vercel.com/phamducduy/obsidian-network/93xQgaaCPB8Ca9FbFKaxJDzZ56qa>

## Supabase Hosted — read-only security checkpoint

- Project `bgmyndhwlkglqrvfunsx`: `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002`, region `ap-southeast-2`.
- Organization plan: **Free**.
- Public tables: 16/16 bật RLS ở checkpoint gần nhất.
- 36 public `SECURITY DEFINER` functions: 36/36 có `search_path = ''`; `anon` EXECUTE = 0; `PUBLIC` EXECUTE = 0; `authenticated` EXECUTE = 31; 4 service-role-only; 1 không cấp EXECUTE cho nhóm role trên.
- Spot-check guard cho admin functions: `private.is_platform_admin()` yêu cầu `auth.uid()` và membership trong `platform_admins`; admin RPCs được kiểm tra dùng `private.require_platform_admin()` hoặc kiểm tra tương đương.
- System notification RPC được kiểm tra giới hạn list/read theo `auth.uid()` và `target_user_id`.
- Sáu bảng RLS-enabled/no-policy không có direct SELECT/INSERT/UPDATE/DELETE grants cho `anon` hoặc `authenticated`.
- Advisor còn 6 unused-index info findings; không drop index từ một snapshot.
- Leaked Password Protection disabled. Supabase chỉ cung cấp HaveIBeenPwned check từ Pro trở lên; không nâng cấp gói trong checkpoint này. Password minimum/complexity hiện tại chưa được xác minh.

Chi tiết: `docs/SECURITY-REVIEW-2026-12-26.md`.

Không có Supabase migration, DDL, DML, ACL, RLS hoặc Auth setting write trong lượt kiểm tra này.

## Những gì đã nghiệm thu và chưa nghiệm thu

| Hạng mục | Trạng thái |
|---|---|
| Vercel Production homepage không yêu cầu login Vercel | USER-CONFIRMED PASS (26/12) |
| Production deployment đúng commit `97fd845` | PASS / READY |
| CI test/typecheck/lint/audit/build/smoke | PASS; 181 Node tests PASS, 0 FAIL, 2 PostgreSQL Local tests SKIP |
| User/Admin browser permission E2E | 18/18 PASS theo output người dùng ngày 25/12 |
| Invitation email thật và accept invitation | NOT RUN |
| System notification mutation acceptance | NOT RUN |
| Account deletion browser/email trên tài khoản test riêng | NOT RUN |
| Responsive/accessibility full-route | NOT RUN |
| CSP Report-Only browser review/enforcement, backup/restore drill, monitoring/incident response | NOT RUN (HSTS header observed at Vercel edge) |

Không dùng khách hàng thật làm test fixture. Không broadcast, gửi email thật hoặc xóa Auth user nếu chưa có tài khoản test, inbox test và phê duyệt rõ ràng.

## Điểm cần theo dõi

1. Review tiếp các authenticated-callable `SECURITY DEFINER` functions theo từng caller và regression test; không bulk-REVOKE vì có RPC là application entry points.
2. Chạy các nghiệp vụ invitation/notification trên test accounts và inbox riêng sau khi được duyệt.
3. Chỉ chạy account deletion trên test account riêng với destructive approval.
4. Hoàn tất responsive/accessibility, CSP/HSTS, backup/restore và observability.
5. Theo dõi ESLint 10 peer dependency warnings; không ép nâng/hạ dependency nếu chưa có CI xác nhận.


## Accessibility và CSP Report-Only baseline — Production release đã triển khai

Commit `97fd845ba0072b4a4dc256b906ed9c29673a4886` đã được GitHub Actions Quality xác minh **SUCCESS** (run `51957807857`) và Vercel triển khai Production ở trạng thái **READY** (`dpl_93xQgaaCPB8Ca9FbFKaxJDzZ56qa`).

- Skip to content và focusable `main#main-content` đã được đưa vào source của Production release. Hai source regression tương ứng PASS trong CI; HTML Production của trang chủ và `/login` đã được kiểm tra thấy liên kết và đích focus.
- Kiểm thử keyboard-only, focus movement thực tế và responsive/accessibility toàn bộ route/viewports vẫn **NOT RUN**.
- `Content-Security-Policy-Report-Only` đã được khai báo trong `next.config.ts` của commit Production; đây không phải enforcement và hiện chưa có `report-to`/`report-uri` để thu thập báo cáo tập trung.
- Browser DevTools CSP violation review, backup/restore drill và incident-response exercise vẫn **NOT RUN**.

Hai test yêu cầu PostgreSQL/Supabase Local tiếp tục **SKIP**, không tính là PASS. Bundle hardening không thay đổi Supabase Hosted, Vercel settings, environment variables, Auth users, email hoặc dữ liệu ứng dụng.
