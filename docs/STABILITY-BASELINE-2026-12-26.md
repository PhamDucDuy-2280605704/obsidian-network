# Stability baseline — 26/12/2026

## Baseline xác minh

- Repository: `PhamDucDuy-2280605704/obsidian-network`.
- Branch: `master`.
- Expected source HEAD: `d048a0dc49d15d10944eaf0110ef908f8fb32cc5`.
- Next.js: `16.5.3`.
- React / React DOM: `19.3.1`.
- TypeScript manifest range: `^5`; dependency lock hiện tại được CI master cài thành công.
- CI runtime: Node.js 24.
- Supabase Hosted: PostgreSQL 17.12, region `ap-southeast-2`.

## Root cause — Dependabot PR #5

PR #5 đã nâng TypeScript lên `7.1.2` cùng một nhóm development dependencies. Trên CI của PR:

- `npm ci`: PASS.
- `npm test`: 167 PASS, 0 FAIL, 2 SKIP.
- Typecheck: PASS.
- ESLint: FAIL vì `typescript-eslint` được `eslint-config-next` kéo theo từ chối TypeScript 7.
- `npm audit`: SKIP do pipeline dừng ở ESLint.

Không merge PR #5 hiện tại. Patch readiness giữ range TypeScript `^5` hiện tại và cấu hình Dependabot bỏ qua major update của TypeScript và `@types/node` cho đến khi có đợt nâng cấp riêng, tài liệu tương thích và CI xanh.

Các PR #2 (`actions/checkout`), #3 (`actions/setup-node`) và #4 (`@supabase/supabase-js`, `nodemailer`) có CI success tại thời điểm kiểm tra; vẫn phải review diff và kiểm tra hành vi phù hợp trước khi merge.

## CI baseline và thay đổi readiness

CI baseline trên master run `51825709780`:

- `npm ci`: PASS.
- `npm test`: 167 PASS, 0 FAIL, 2 SKIP.
- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- `npm audit --audit-level=high`: PASS, 0 vulnerabilities tại run này.
- Production build và smoke test chưa nằm trong workflow baseline.

Patch readiness bổ sung `npm run build` và `npm run test:smoke` vào GitHub Actions, đồng thời cập nhật `scripts/RUN-VALIDATION.ps1` để local validation có cả npm audit.

Kết quả hai bước mới chỉ được coi là PASS sau khi workflow mới chạy thành công. Không suy diễn từ cấu hình YAML hay test assertion.

## Validation boundaries

- Local PowerShell trên máy người dùng chưa được chạy/xác minh trong phiên review này.
- Không chạy Docker/Supabase Local.
- Không apply Supabase migration, thay Hosted schema/RLS/grants/settings hoặc dữ liệu.
- Không commit/push/merge/PR hoặc deploy.
- Hai test PostgreSQL Local trong Node suite tiếp tục SKIP theo cấu hình hiện tại.
- Browser Permission E2E 18/18 PASS là output người dùng cung cấp ở checkpoint 25/12, chỉ xác minh session và quyền đọc.

## Exit criteria trước release

1. Dependabot PR #5 cũ không được merge; dependency toolchain được review riêng.
2. CI mới PASS toàn bộ test, typecheck, lint, audit, build và smoke.
3. Invitation, account deletion và system notifications có browser/email acceptance được phê duyệt, dùng tài khoản thử nghiệm.
4. SQL/pgTAP có kết quả trên PostgreSQL test target phù hợp; không chạy Local nếu quy trình không sử dụng.
5. Responsive/accessibility, production Auth/email, CSP/HSTS, backup/restore và monitoring được nghiệm thu.
6. Handoff phản ánh đúng commit, migration history và QA evidence.
