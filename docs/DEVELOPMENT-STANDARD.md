# Development Standard — nguồn chuẩn cho các lần làm việc tiếp theo

**Phạm vi:** mọi thay đổi tiếp theo trong OBSIDIAN NETWORK phải tuân thủ tài liệu này và các tài liệu chuyên môn được liên kết từ `README.md`.

## 1. Thứ tự nguồn sự thật

1. Working tree hiện tại và kết quả lệnh tại đúng thời điểm làm việc.
2. Mã chạy trong `src/`, `supabase/migrations/`, `supabase/checks/` và `supabase/tests/`.
3. Regression tests trong `kiem-thu/`, cùng lệnh chạy được trong `package.json` và CI.
4. Tài liệu chuẩn hiện tại được liên kết từ `README.md`.
5. Commit history và tài liệu lịch sử chỉ để tìm bối cảnh, không dùng làm trạng thái hiện hành.

Nếu tài liệu mâu thuẫn với source/tests hoặc trạng thái Hosted được kiểm tra mới hơn, ghi nhận khác biệt và cập nhật tài liệu chuẩn. Không tái sử dụng dated handoff, patch README, manifest, project-tree snapshot hoặc source dump làm nguồn hướng dẫn.

## 2. Trước mỗi thay đổi

- Đọc `README.md`, tài liệu chuyên môn của module và mục liên quan trong `QUALITY-AND-ACCEPTANCE.md`.
- Kiểm tra branch, HEAD, `git status`, `git diff` và file người dùng đang thay đổi; không ghi đè thay đổi chưa commit.
- Xác định đúng module, route, action, schema, RLS/RPC và test hiện có trước khi tạo file mới.
- Dùng tài liệu Next.js được cài trong project cho API/version hiện tại; không giả định API Next.js cũ.
- Khi làm Supabase, đối chiếu migration source với Hosted migration history trước khi đề xuất thao tác.
- Không hỏi lại thông tin đã có trong source/config hoặc người dùng đã cung cấp.

## 3. Quy tắc code

- Server Components mặc định; Client Component chỉ khi thực sự cần tương tác.
- Authorization luôn ở server và database; không tin user ID, email, role hay Workspace ID từ client.
- Service-role chỉ ở server-only code.
- Mỗi mutation phải kiểm tra actor, target, resource scope, invariant và audit.
- RLS phải hẹp theo user/workspace; không thêm policy rộng để xóa Advisor warning.
- Không thêm mock data vào production UI.
- TypeScript strict giữ nguyên; không tắt rule để né lỗi.
- Dependency phải được pin/lock phù hợp; không nâng cấp lớn để xóa warning nếu chưa có compatibility review + CI.
- UI phải kiểm tra tiếng Việt, tên/email dài, màn hình hẹp, keyboard/focus, loading/empty/error/unauthorized.
- Không tạo route, package, folder hoặc abstraction chưa có use case thuộc sáu module đã duyệt.

## 4. Quy ước test — một nơi cho mỗi trách nhiệm

| Trách nhiệm | Nguồn chuẩn |
|---|---|
| Unit/source/regression | `kiem-thu/` và `npm test` |
| Điểm vào duy nhất của Node.js tests | `kiem-thu/chay-toan-bo.test.mjs` — nạp toàn bộ mô-đun |
| SQL/pgTAP | `supabase/tests/` và runner opt-in; chỉ PostgreSQL test target riêng |
| TypeScript | `npm run typecheck` |
| ESLint | `npm run lint` |
| Dependency audit | `npm audit --audit-level=high` |
| Production build | `npm run build` |
| Local built-app smoke | `npm run test:smoke` |
| Production HTTP (GET/read-only) | `npm run test:production:http` |
| Production browser public pages (read-only) | `npm run test:production:browser` |
| Tổng hợp Production public acceptance | `npm run test:production` |
| Permission E2E cần test accounts | `scripts/permission-matrix-e2e.mjs` theo runbook |

Không tạo test file theo số patch, version patch hoặc ngày. Trước khi thêm test mới, tìm test domain hiện có và mở rộng nó nếu trách nhiệm giống nhau. Chỉ tách file khi đó là một test domain có ý nghĩa độc lập. Không giữ bản sao test output, snapshot source hoặc bản test cũ đã được thay thế.

SQL/pgTAP test là `NOT RUN` nếu runner skip. Không chạy `supabase/tests/*.sql` lên Supabase Hosted chỉ vì script có `BEGIN/ROLLBACK`.

## 5. Quy trình validation chính thức trên Windows

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
& '.\scripts\RUN-VALIDATION.ps1'
```

Tập lệnh này dừng ở bước lỗi đầu tiên. Khi sửa test hoặc tooling, chạy focused test trước, sau đó chạy full validation. Nếu có thay đổi route, auth, headers hoặc browser UX, chạy thêm:

```powershell
npm run test:production
```

Production acceptance hiện chỉ kiểm tra public routes, headers và guest redirect; không chứng minh các route authenticated đã được thử với tài khoản thật.

## 6. Supabase / Vercel / email — ranh giới vận hành

- Supabase Hosted là database chính. Chỉ đọc trước; không `db push`, migration apply, SQL write, reset, truncate, grant/revoke, RLS/Auth config mutation nếu chưa có **phê duyệt rõ ràng**.
- Project hiện chọn Supabase Free và không dùng Docker/Supabase Local như workflow mặc định. Không tự đổi lựa chọn này.
- Không thêm lệnh reset database vào bộ lệnh chuẩn. Mọi thao tác reset chỉ được thực hiện trên target test riêng khi có yêu cầu và phê duyệt rõ.
- Không gửi email chẩn đoán hoặc tạo invitation nếu chưa có người nhận thử nghiệm được xác định và xác nhận.
- Không broadcast System Notification vào người dùng thật.
- Account Deletion là thao tác destructive; chỉ test tài khoản disposable và phê duyệt cụ thể.
- Không đổi Vercel env, settings, domains, deployment protection hoặc deploy nếu chưa được yêu cầu.
- Không đưa environment files/keys vào ZIP, commit, test fixture hoặc logs.

## 7. Repository hygiene

Giữ `src/`, `supabase/migrations/`, `supabase/checks/`, `supabase/tests/`, `scripts/`, `kiem-thu/`, `docs/` và config root. Chỉ tạo `public/` khi có static asset được source tham chiếu.

Không commit/đóng gói:
- `.git/`, `node_modules/`, `.next/`, `.vercel/`, `supabase/.temp/`, `supabase/.branches/`, `coverage/`, `dist/`, `build/`, `.turbo/`, `*.tsbuildinfo`.
- Không giữ starter assets mặc định Next.js trong `public/` nếu source không tham chiếu; thêm asset chỉ khi website thật sự dùng.
- `.env*` ngoại trừ `.env.example`, credentials, local E2E config và Supabase CLI temporary state.
- `*.bak`, `*.old`, source dump, `PROJECT-TREE` snapshot, patch manifests hoặc handoff theo từng lần vá.

Chỉ có một bản migration chính thức dưới `supabase/migrations/`; không copy y nguyên vào `migration-templates/`.

## 8. Quy trình giao thay đổi

- Ưu tiên một batch có phạm vi rõ, không phát hành nhiều ZIP nhỏ nối tiếp do thiếu đối chiếu.
- Hạn chế patch installer. Nếu bắt buộc đóng gói, phải kiểm tra đúng repository state và preconditions thực tế, backup trước khi ghi, xử lý CRLF/LF, chạy focused tests và rollback khi fail; không hard-code checksum của một phiên bản file giả định hoặc tự đoán cấu trúc.
- Không xóa thay đổi đang có trong working tree.
- Không commit/push thay người dùng. Người dùng review/commit/push bằng GitHub Desktop.
- Chỉ đưa một commit title sau khi full validation và các acceptance tương ứng đã đạt; ghi `NOT RUN` cho mọi gate chưa có bằng chứng.

## 9. Tiêu chí hoàn thành

Một nhiệm vụ chỉ được gọi là xong khi:
1. Source và test đã được chỉnh tại đúng nơi chuẩn.
2. Focused tests và full validation PASS.
3. Typecheck, lint, audit, build và smoke được ghi nhận riêng.
4. Production check chỉ được đánh dấu PASS khi có output thật từ target.
5. Database/email/user data mutations chỉ được chạy với approval và test target hợp lệ.
6. README/tài liệu chuyên môn/canonical quality status được cập nhật; không tạo thêm handoff hoặc bản report trùng.
