# Workspace Management — đặc tả nghiệp vụ, dữ liệu và bảo mật

> **Trạng thái hiện tại:** Workspace core và invitation đã được triển khai trong source và có migration chính thức trong `supabase/migrations/`. Đây là tài liệu đặc tả nghiệp vụ/bảo mật; không dùng nó làm báo cáo trạng thái release.
>
> **Nguồn trạng thái:** `docs/QUALITY-AND-ACCEPTANCE.md`. Migration inventory và Hosted history: `docs/DATABASE-MIGRATIONS.md`. Không dùng snapshot Local hoặc kế hoạch triển khai lịch sử làm trạng thái hiện hành.
>
> **Tài liệu liên quan:** `docs/ARCHITECTURE.md`, `docs/ERD.md`, `docs/RBAC-MATRIX.md`, `docs/BUSINESS-FLOWS.md`, `docs/SECURITY.md`, `docs/WORKSPACE-TASKS-PROJECTS.md`. Tài liệu này là nguồn nghiệp vụ chi tiết cho Workspace và invitation; trạng thái test được tập trung duy nhất trong Quality & Acceptance.

## 1. Mục tiêu và ranh giới

Workspace Management cung cấp khả năng tạo và quản lý Workspace, thành viên, vai trò Workspace, quyền sở hữu, vòng đời archive/restore và nền tảng invitation.

Bao gồm:

- Tạo nhiều Workspace cho một tài khoản đã xác thực.
- Xem Workspace và danh sách thành viên theo membership.
- Quản lý thông tin Workspace.
- Mời thành viên qua invitation; chỉ tạo membership sau khi accept hợp lệ.
- Đổi role, gỡ thành viên và chuyển Owner.
- Archive/restore Workspace mà không xóa vật lý dữ liệu.
- Ghi audit bất biến cho các thao tác nhạy cảm.
- RLS, RPC authorization và kiểm thử cô lập Workspace.

Không bao gồm Chat/DM, Calendar/Gantt, Goals, Documents/File Management, AI Assistant/API, Google Calendar, GitHub OAuth, Webhooks, PWA/offline, browser push hoặc native mobile. Projects & Tasks được mô tả riêng tại `docs/WORKSPACE-TASKS-PROJECTS.md`. In-app Notifications và Platform Admin là các module riêng đã có implementation; xem `docs/NOTIFICATIONS.md` và `docs/PLATFORM-ADMIN.md`.

## 2. Quyết định chuẩn hóa và xử lý mâu thuẫn

### 2.1 Hợp nhất Workspace Owner và Admin

- Workspace chỉ có ba role: `owner`, `member`, `viewer`. Không tồn tại role Workspace `admin` trong database, RPC, API, UI hoặc invitation.
- Owner là role quản trị duy nhất trong phạm vi một Workspace và có toàn bộ quyền quản trị Workspace, gồm sửa thông tin/slug, mời và thu hồi lời mời, đổi role Member/Viewer, gỡ thành viên, chuyển Owner, archive và restore.
- Member có thể xem Workspace, danh sách thành viên và nội dung mà policy hiện tại cho phép; không có quyền quản trị Workspace.
- Viewer chỉ có quyền đọc trong phạm vi Workspace theo các quyền được cấp; không có quyền mutation.
- Platform Admin là quyền cấp nền tảng, tách khỏi Workspace role. Platform Admin mặc định được đọc toàn bộ nội dung riêng tư thuộc mọi Workspace, kể cả Workspace không có membership; quyền này chỉ là đọc và không tự cấp quyền ghi, sửa, xóa hoặc thao tác thay người dùng.
- Khi chuyển Owner, Owner cũ trở thành `member` theo mặc định. Không còn tuỳ chọn gán lại role `admin` hoặc giữ một role đặc quyền trung gian. Owner mới phải là Member hoặc Viewer đang tồn tại trong cùng Workspace.

### 2.2 Invitation do Owner quản lý

Chỉ Owner được tạo, revoke và resend invitation. Invitation chỉ có thể cấp `member` hoặc `viewer`; không có role `owner` hoặc `admin` trong invitation. Người nhận chỉ trở thành thành viên sau khi accept hợp lệ và email đã xác minh khớp.

### 2.3 Slug và dữ liệu Workspace

Các giới hạn sau được chốt làm chuẩn triển khai ban đầu:

- `name`: trim khoảng trắng; dài 1–100 ký tự.
- `description`: nullable; tối đa 500 ký tự sau trim.
- `slug`: lưu lowercase ASCII; 3–48 ký tự; khớp `^[a-z0-9]+(?:-[a-z0-9]+)*$`; duy nhất toàn hệ thống.
- Slug được phép đổi bởi Owner; không phải căn cứ phân quyền. Mọi mutation dùng `workspace_id` UUID và xác minh membership/role ở database.
- Đổi slug không đổi `workspace_id`, không chuyển membership và không tạo Workspace mới.

### 2.4 Quyền sở hữu và vòng đời

- Mỗi Workspace có đúng một membership `owner`, kể cả khi Workspace archived.
- Chỉ Owner hiện tại chuyển quyền Owner; thao tác là một transaction atomic.
- Khi transfer, Owner cũ trở thành `member`; không có tuỳ chọn giữ role đặc quyền hoặc chuyển Owner qua một bước trung gian.
- Không có thao tác physical delete Workspace trong Workspace Management.
- Archive giữ nguyên Workspace, membership và audit. **Ở giai đoạn 4A**, `archive_workspace` chỉ cập nhật trạng thái Workspace và ghi `workspace_archived`; function tuyệt đối không tham chiếu `workspace_invitations` vì bảng này chưa tồn tại. **Sau migration 4B**, function được `CREATE OR REPLACE` để revoke toàn bộ invitation `pending` và ghi từng audit event `invitation_revoked` trong cùng transaction archive. Restore không làm sống lại invitation cũ. Workspace archived không nhận invitation/membership mới và chặn ordinary business writes. Owner vẫn có thể restore.
- Không triển khai luồng tự rời Workspace trong release đầu tiên; không được tự xóa membership Owner.

## 3. RBAC Workspace Management

| Hành động | Guest | User chưa là thành viên | Owner | Member | Viewer | Platform Admin |
|---|---:|---:|---:|---:|---:|---:|
| Xem Workspace và nội dung riêng tư | — | — | ✓ | ✓ | ✓ | ✓, chỉ đọc |
| Xem danh sách thành viên | — | — | ✓ | ✓ | ✓ | ✓, chỉ đọc |
| Tạo Workspace và trở thành Owner | — | ✓ | — | — | — | — |
| Sửa `name` / `description` | — | — | ✓ | — | — | — |
| Đổi slug | — | — | ✓ | — | — | — |
| Tạo/revoke/resend invitation | — | — | ✓ | — | — | — |
| Accept invitation của chính mình | — | ✓, email xác minh khớp | — | — | — | — |
| Gỡ Member/Viewer khỏi Workspace | — | — | ✓ | — | — | — |
| Chuyển role giữa Member và Viewer | — | — | ✓ | — | — | — |
| Chuyển Owner | — | — | ✓ | — | — | — |
| Archive/restore | — | — | ✓ | — | — | — |
| Đọc Workspace không cần membership | — | — | — | — | — | ✓, chỉ đọc |

Platform Admin và Workspace roles là hai miền quyền độc lập. Platform Admin đọc được Workspace/private membership data trên toàn nền tảng theo quyền read-only; không được suy diễn quyền ghi, sửa hoặc xóa. UI ẩn nút không phải security boundary.

## 4. Mô hình dữ liệu Workspace

Workspace Management thêm bốn bảng vào schema hiện tại:

### 4.1 `workspaces`

Các cột logic:

- `id uuid primary key default gen_random_uuid()`.
- `name text not null` với check trim 1–100 ký tự.
- `slug text not null unique` lowercase ASCII, 3–48 ký tự, theo regex ở mục 2.3.
- `description text null` tối đa 500 ký tự.
- `status text not null default 'active'`, chỉ `active` hoặc `archived`.
- `created_by uuid null references auth.users(id) on delete set null`.
- `archived_at timestamptz null`, `archived_by uuid null references auth.users(id) on delete set null`.
- `created_at`, `updated_at` là `timestamptz not null` do database quản lý.

Check constraint phải bảo đảm `status='active'` thì `archived_at` và `archived_by` đều null; `status='archived'` thì `archived_at` có giá trị. `archived_by` có thể null sau account retention/deletion.

### 4.2 `workspace_members`

- `workspace_id uuid not null references workspaces(id) on delete restrict`.
- `user_id uuid not null references auth.users(id) on delete restrict`.
- `role text not null`, một trong `owner`, `member`, `viewer`.
- `joined_at timestamptz not null default now()`.
- Primary key `(workspace_id, user_id)`.
- Partial unique index trên `workspace_id` với predicate `role='owner'` để ngăn nhiều Owner.
- Index phụ theo `(user_id, workspace_id)` phục vụ truy vấn Workspace của người dùng.

`ON DELETE RESTRICT` với `auth.users` là chủ ý: không cho xóa Auth user khi vẫn còn membership. Account Deletion hiện không tự động chuyển Owner hoặc xóa membership để vượt qua ràng buộc này; yêu cầu bị chặn nếu tài khoản còn quan hệ Workspace chưa được xử lý theo quy trình được hỗ trợ. Gỡ membership không cascade xóa Auth user hoặc profile.

### 4.3 `workspace_invitations`

- `id uuid primary key`.
- `workspace_id uuid not null references workspaces(id) on delete restrict`.
- `email_normalized text not null`: trim và lowercase trước khi lưu.
- `role text not null`, chỉ `member`, `viewer`; tuyệt đối không mời role `owner`.
- `token_hash text not null unique`: SHA-256 hex 64 ký tự; không lưu raw token.
- `created_by uuid null references auth.users(id) on delete set null`.
- `created_at timestamptz not null default now()`.
- `expires_at timestamptz not null`, đúng bằng `created_at + interval '7 days'`.
- `status text not null`: `pending`, `accepted`, `revoked`, `expired`.
- `accepted_at`, `accepted_by`, `revoked_at`, `revoked_by` nullable; actor FK dùng `ON DELETE SET NULL` để giữ lịch sử.
- `delivery_status` theo dõi `queued`, `sent`, `failed`; `sent_at` nullable và `last_delivery_error_code` nullable. CHECK constraint bảo đảm: `queued` có `sent_at IS NULL` và không có error code; `sent` có `sent_at IS NOT NULL` và không có error code; `failed` có `sent_at IS NULL` và error code thuộc allowlist cố định (`provider_unavailable`, `rate_limited`, `invalid_recipient`, `unknown`). Không lưu raw SMTP response, response body, recipient email trong lỗi, token hoặc secret.
- `sent` chỉ có nghĩa provider đã chấp nhận yêu cầu gửi; không khẳng định email đã vào inbox hoặc người nhận đã đọc.
- `queued` được ghi khi invitation được tạo trước bước gửi. Backend chỉ chuyển sang `sent` sau provider acceptance hoặc `failed` sau lỗi đã sanitize. Nếu tiến trình chết trước khi ghi nhận kết quả, trạng thái còn `queued`; Owner có thể resend bằng invitation mới với token mới, đồng thời revoke invitation cũ. Không tái sử dụng raw token cũ.
- Partial unique index `(workspace_id, email_normalized)` cho `status='pending'`; trước khi tạo lời mời mới, RPC phải chuyển invitation pending đã hết hạn sang `expired`.
- Index trên `(workspace_id, status, created_at desc)` và `expires_at` nếu query plan xác nhận cần.

Mỗi Workspace chỉ có một invitation pending cho một email tại một thời điểm. Không tự đổi role nếu email đó đã là member. Resend phải revoke invitation cũ hoặc đánh dấu expired rồi tạo token mới.

### 4.4 `workspace_audit_logs`

- `id uuid primary key`.
- `workspace_id uuid not null references workspaces(id) on delete restrict`.
- `actor_user_id uuid null references auth.users(id) on delete set null`.
- `action text not null`, allowlist: `workspace_created`, `workspace_updated`, `workspace_slug_changed`, `member_invited`, `invitation_revoked`, `invitation_accepted`, `member_removed`, `member_role_changed`, `owner_transferred`, `workspace_archived`, `workspace_restored`.
- `target_user_id uuid null references auth.users(id) on delete set null`.
- `invitation_id uuid null` (cột nullable; khóa ngoại được bổ sung ở migration 4B theo quy tắc thứ tự bên dưới).
- `metadata jsonb not null default '{}'`, chỉ key allowlist đã định nghĩa theo action.
- `created_at timestamptz not null default now()`.

Allowlist metadata cố định do RPC dựng, không nhận JSON tùy ý từ client:

| `action` | Metadata key được phép |
|---|---|
| `workspace_created` | `slug` |
| `workspace_updated` | `changed_fields` (chỉ `name`, `description`) |
| `workspace_slug_changed` | `old_slug`, `new_slug` |
| `member_invited` | `role` |
| `invitation_revoked` | Không có metadata bổ sung (`{}`); invitation id lưu ở cột riêng |
| `invitation_accepted` | `role` |
| `member_removed` | `removed_role` |
| `member_role_changed` | `old_role`, `new_role` |
| `owner_transferred` | `former_owner_role` |
| `workspace_archived` / `workspace_restored` | Không có key bắt buộc; mặc định `{}` |

Không đưa email, raw token, token hash, tên hiển thị, nội dung description, password, cookie, SMTP response hoặc secret vào metadata. `target_user_id` lưu ở cột riêng khi có đối tượng tài khoản cụ thể.

Audit insert cùng transaction với mutation. Table append-only: không cấp UPDATE/DELETE cho client. `workspace_audit_logs` không cấp SELECT trực tiếp cho client; Platform Admin có quyền đọc thông qua policy/entry point được triển khai trong migration Notifications. Không ghi raw token, token hash, cookie, password, SMTP secret hoặc email không cần thiết.

**Thứ tự migration:** `workspace_audit_logs` được tạo ở 4A, còn `workspace_invitations` chỉ được tạo ở 4B. Vì vậy migration 4A chỉ tạo cột nullable `invitation_id uuid` và chưa tạo FK. Migration 4B tạo `workspace_invitations` trước, sau đó mới thêm FK `workspace_audit_logs.invitation_id REFERENCES workspace_invitations(id) ON DELETE SET NULL`. Các action `member_invited`, `invitation_revoked` và `invitation_accepted` chỉ được phát sinh sau khi migration 4B đã được áp dụng.

## 5. Bảo đảm invariant Owner

Partial unique index chỉ bảo đảm **tối đa một** Owner; nó không tự bảo đảm Workspace không bị mất Owner. Schema hiện tại sử dụng cả hai lớp:

1. Unique partial index `workspace_members(workspace_id) WHERE role='owner'` để cấm hai Owner.
2. Deferred constraint trigger kiểm tra tại thời điểm commit rằng mỗi Workspace còn tồn tại có đúng một row `workspace_members.role='owner'`.

Migration Workspace Core đã cài deferred constraint triggers trên cả `workspaces` và `workspace_members`. Trigger membership kiểm tra trạng thái cuối transaction, bao gồm Workspace cũ/mới khi membership thay `workspace_id`. Trigger là `DEFERRABLE INITIALLY DEFERRED`, nên không chặn các bước trung gian bên trong RPC create/transfer. Client không có quyền DML trực tiếp để tự ghi role `owner`.

Các RPC `create_workspace` và `transfer_workspace_owner` phải là transaction duy nhất:

- Create: insert Workspace, insert membership Owner và audit event trước khi commit.
- Transfer: lock Workspace row `FOR UPDATE`; xác minh actor là Owner; xác minh target là member trong cùng Workspace; hạ role Owner cũ thành role hợp lệ; nâng target thành Owner; cập nhật audit event; deferred trigger xác minh đúng một Owner tại commit.
- Không có API client-side nào được ghi trực tiếp role `owner`.

Test phải thử cả trạng thái trung gian trong transaction và hai transfer đồng thời. Không được có commit nào với zero hoặc multiple Owner.

## 6. RLS, grants và RPC security

### 6.1 RLS

Bật RLS trên cả bốn bảng. Các policy tối thiểu:

- `workspaces SELECT`: user thông thường cần membership trong đúng `workspace_id`; Platform Admin được SELECT mọi Workspace theo quyền cấp nền tảng.
- `workspace_members SELECT`: user thông thường chỉ đọc membership rows trong Workspace mình là thành viên; Platform Admin được SELECT toàn nền tảng.
- `workspace_invitations`: không expose trực tiếp qua Data API; danh sách invitation chỉ qua RPC Owner-scoped, trả DTO đã loại `token_hash`.
- `workspace_audit_logs`: RLS enabled; Notifications cấp SELECT-only cho Platform Admin; không cấp INSERT/UPDATE/DELETE cho client.

Dùng helper `private.is_workspace_member(p_workspace_id uuid)` nếu cần tránh policy recursion; helper phải `SECURITY DEFINER`, `STABLE`, đặt `search_path=''`, qualify đầy đủ object bằng schema và chỉ nhận workspace id. Helper chỉ kiểm tra `auth.uid()` từ JWT hiện tại, không nhận actor id do client chọn. Không thêm schema `private` vào `[api].schemas` trong `supabase/config.toml`; cấp `USAGE` trên schema và `EXECUTE` đúng helper cho `authenticated`, revoke khỏi `PUBLIC` và `anon`. Helper chỉ dùng trong policy predicate, không tạo public RPC tương ứng để tránh biến kết quả membership thành endpoint dò quyền.

### 6.2 Grants

- `REVOKE ALL` trên các bảng khỏi `anon` và `authenticated` trước khi cấp quyền tối thiểu.
- `authenticated` chỉ được `SELECT` `workspaces` và `workspace_members` khi RLS cho phép. Không cấp INSERT/UPDATE/DELETE trực tiếp.
- Không cấp direct table access cho `workspace_invitations`; invitation chỉ đọc qua RPC projection loại token hash. `workspace_audit_logs` chỉ cấp SELECT cho Platform Admin qua RLS; không cấp INSERT/UPDATE/DELETE cho client.
- Không cấp quyền tự nâng role hoặc ghi audit từ client.

### 6.3 RPC mutation

Mọi mutation dùng các PostgreSQL RPC có `SECURITY DEFINER`, `SET search_path=''`, schema-qualified references và xác minh actor bằng `auth.uid()`:

- `create_workspace`.
- `list_workspace_members`: user có membership cùng Workspace hoặc Platform Admin được gọi; trả `user_id`, `display_name`, `role`, `joined_at` tối thiểu. Đây là trusted projection để không mở rộng policy `profiles_select_own`.
- `update_workspace_details`.
- `change_workspace_slug`.
- `change_workspace_member_role`.
- `remove_workspace_member`.
- `transfer_workspace_owner`.
- `archive_workspace` / `restore_workspace`.
- `create_workspace_invitation` / `list_workspace_invitations` / `revoke_workspace_invitation` / `resend_workspace_invitation`.
- `accept_workspace_invitation`.
- `record_workspace_invitation_delivery`: RPC nội bộ chỉ dành cho `service_role`, chỉ cập nhật `delivery_status`, `sent_at` và `last_delivery_error_code`; không được grant cho `authenticated`, `anon` hoặc `PUBLIC`.

Revoke EXECUTE khỏi `PUBLIC` và `anon`; chỉ grant cho `authenticated` đối với user-facing RPC. Mỗi function tự kiểm tra quyền cụ thể; không dựa vào quyền do UI gửi. Function list invitation chỉ trả metadata được phép, không trả `token_hash`. `record_workspace_invitation_delivery` chỉ grant EXECUTE cho `service_role` và chỉ được gọi từ backend server-side sau khi provider trả kết quả; không expose service-role key cho browser, không dùng RPC này cho thao tác membership/authorization của người dùng.

Các Next.js Server Actions/Route Handlers gọi RPC nghiệp vụ bằng Supabase SSR client gắn session user. Chỉ bookkeeping kết quả gửi email mới được dùng server-only `service_role` qua RPC giới hạn nêu trên; không dùng service-role key cho thao tác người dùng thông thường.

## 7. Invitation lifecycle và bảo vệ token

1. Chỉ Owner của Workspace active được tạo/revoke invitation. User đã là member của Workspace không được mời lại để nâng role qua invitation.
2. Next.js server tạo raw token bằng CSPRNG tối thiểu 32 bytes (ví dụ `crypto.randomBytes(32)` hoặc Web Crypto), encode base64url. Raw token chỉ tồn tại trong bộ nhớ server và URL/link gửi cho người nhận; tuyệt đối không ghi raw token vào database, log, analytics hoặc error report.
3. Server tính SHA-256 hex (64 lowercase hex) và truyền `token_hash` vào RPC `create_workspace_invitation`; RPC chỉ lưu hash, `email_normalized = lower(btrim(email))`, role allowlist và `expires_at = created_at + interval '7 days'`. RPC trả invitation id, không trả token hash cho client.
4. Link invitation phải dùng HTTPS. Trang nhận token không gửi token qua analytics/referrer; response đặt `Referrer-Policy: no-referrer`. Server action nhận token, hash lại bằng SHA-256 và chỉ truyền hash cho `accept_workspace_invitation`.
5. `accept_workspace_invitation` là `SECURITY DEFINER`, `search_path=''`, schema-qualified và chỉ EXECUTE cho `authenticated`. Function không nhận `user_id` hoặc email do client gửi; lấy actor duy nhất từ `auth.uid()` và từ chối nếu null.
6. Bên trong chính RPC accept, function đọc `auth.users` theo `id = auth.uid()` (khóa row phù hợp trong transaction), xác nhận `email_confirmed_at IS NOT NULL`, lấy email hiện tại và chuẩn hóa `lower(btrim(email))`. So sánh chính xác với `workspace_invitations.email_normalized`. Không chỉ dựa vào kiểm tra ở Next.js/UI hoặc claim do client tự gửi.
7. Accept RPC tra cứu Workspace id trước, khóa Workspace rồi khóa invitation `FOR UPDATE` (cùng thứ tự với archive/revoke/resend để tránh lock inversion), xác minh hash, `status='pending'`, `expires_at > now()`, Workspace active, email đã xác minh khớp và user chưa có membership trong Workspace. Hash không hợp lệ/hết hạn/đã dùng/revoked/đã accepted, email chưa verify/sai email hoặc user đã là member đều bị từ chối bằng lỗi chung để hạn chế dò trạng thái.
8. Sau khi kiểm tra, RPC insert membership theo role đã mời và đánh dấu invitation accepted trong cùng transaction; audit `invitation_accepted` cũng nằm trong transaction. Unique membership, row lock và điều kiện state ngăn replay/concurrent accept. Không có đường nâng role hiện hữu bằng invitation.
9. Trước khi tạo invitation mới, RPC chuyển invitation `pending` đã quá hạn thành `expired`; partial unique index `(workspace_id, email_normalized) WHERE status='pending'` chỉ giữ một invitation pending cho mỗi email/Workspace.
10. Resend không tái sử dụng raw token. Owner resend bằng cách revoke invitation cũ, tạo invitation mới với token/hash mới và thời hạn 7 ngày mới trong transaction; audit revoke/create được ghi cùng transaction. Token/link cũ lập tức vô hiệu.
11. Delivery được tạo ở trạng thái `queued`. Backend gửi email bằng provider đã cấu hình; chỉ sau khi provider chấp nhận yêu cầu gửi mới gọi `record_workspace_invitation_delivery` để đặt `sent` và `sent_at`. Khi lỗi, backend chỉ ghi mã lỗi allowlist đã sanitize và đặt `failed`. `sent` không khẳng định inbox delivery. Nếu process dừng khi còn `queued`, Owner có thể resend theo bước 10; invitation cũ bị revoke.
12. `record_workspace_invitation_delivery` chỉ cho `service_role` thực thi, không đổi `status`, `token_hash`, `email_normalized`, role hoặc expiry. Service-role key chỉ tồn tại server-side và không được dùng cho các mutation Workspace của người dùng.

**Email provider implementation và acceptance:** source hiện có `src/lib/workspaces/mailer.ts`; Production mặc định dùng SMTP server-only với các biến `OBSIDIAN_AUTH_SMTP_*` đã mô tả trong `docs/DEPLOYMENT.md`. Normal invitation flow đã được người dùng xác nhận email đến inbox thử nghiệm và accept thành công. Wrong-email/expired/revoked/replay/resend negative cases vẫn là `NOT RUN` cho tới khi có test identities và PostgreSQL test target riêng; không dùng Supabase Local/Mailpit làm workflow mặc định.

## 8. Audit và tính nhất quán giao dịch

Các thao tác sau phải ghi `workspace_audit_logs` trong cùng transaction với dữ liệu nghiệp vụ: create/update/slug change, invite/revoke/accept, remove/change role, owner transfer, archive/restore. Nếu audit insert thất bại, mutation phải rollback.

RPC tự dựng metadata theo allowlist ở mục 4.4; không nhận metadata tùy ý do client gửi. Với invitation, audit chỉ lưu invitation id ở cột `invitation_id`, role hoặc reason allowlist; không ghi email hay token.

Audit là append-only đối với application roles: `authenticated`/`anon` không có SELECT/INSERT/UPDATE/DELETE trực tiếp; không có RPC user-facing để sửa/xóa audit. `ON DELETE SET NULL` trên actor/target là hành vi referential cleanup duy nhất được cho phép khi quy trình account deletion đã được duyệt; phần action, workspace, metadata và thời điểm tạo không được sửa. Không có physical delete Workspace trong Workspace Management.

Đây là lịch sử tiến hóa giữa migration Workspace Core và Workspace Invitations: phiên bản đầu của `archive_workspace` chưa quản lý invitation vì bảng invitation chưa tồn tại; migration Workspace Invitations đã thay thế function để khóa Workspace, revoke từng invitation pending và ghi `invitation_revoked` cùng `workspace_archived` trong một transaction. Đây chỉ là mô tả migration history; hành vi hiện tại là phiên bản sau.

## 9. Kiểm thử nghiệp vụ và database

### Schema và invariant

- Migration Workspace Core tạo `workspaces`, `workspace_members`, `workspace_audit_logs` cùng FK/CHECK/UNIQUE/index/RLS; FK đến invitation được hoãn do thứ tự phụ thuộc.
- Migration Workspace Invitations tạo `workspace_invitations` cùng constraints/index/RLS và sau đó bổ sung FK từ `workspace_audit_logs.invitation_id`. Hai nhãn 4A/4B là tên giai đoạn lịch sử, không phải phần việc còn chờ triển khai.
- Mỗi Workspace có đúng một Owner sau create/transfer.
- Từ chối Workspace không có Owner tại commit và từ chối hai Owner.
- Slug normalize/validation/unique đúng; đổi slug không đổi UUID/membership.
- Auth user không thể bị xóa khi còn membership.

### RLS và cô lập dữ liệu

- Guest/anon không đọc hoặc ghi Workspace.
- User A chỉ thấy Workspace và member list mà A thuộc về.
- User B không đọc được Workspace A dù biết UUID/slug.
- Platform Admin không có membership vẫn được đọc Workspace A qua policy read-only; user thông thường không có membership vẫn bị cô lập.
- Member/Viewer đọc được nội dung metadata và member list theo quyền; không mutation.

### Role mutation

- Chỉ Owner đổi role thành viên và chỉ giữa `member` ↔ `viewer`; không tồn tại role Workspace Admin.
- Member/Viewer không đổi role, không mời hoặc gỡ thành viên.
- Không thể remove Owner hoặc tự remove Owner; transfer chỉ do Owner hiện tại.
- Owner A không thao tác được membership B.
- Remove đúng `(workspace_id,user_id)`; Auth user, profile và membership của Workspace khác còn nguyên.

### Owner transfer và archive

- Transfer chỉ Owner hiện tại; target phải là member trong cùng Workspace.
- Transfer atomic, Owner cũ trở thành Member, chính xác một Owner sau commit.
- Concurrent transfer không tạo zero/multiple Owner.
- Archive giữ nguyên workspace/membership; pending invitations bị revoke atomic; chặn invite và ordinary writes.
- Restore chỉ Owner; audit event được ghi cùng transaction và không khôi phục invitation cũ.

### Invitation

- Chỉ Owner tạo/revoke/resend; Member/Viewer bị từ chối.
- Không mời role Owner; email normalize; pending duplicate bị chặn; pending đã quá hạn được đánh dấu expired trước khi tạo invitation mới.
- Token được tạo bằng CSPRNG tối thiểu 32 bytes; SHA-256 hash là 64 lowercase hex; raw token không nằm trong database/output/log/analytics.
- Accept RPC tự lấy `auth.uid()`, đọc `auth.users` và xác minh `email_confirmed_at IS NOT NULL` ngay trong database; không nhận user id/email từ client.
- Chỉ email đã xác minh và normalized khớp invitation mới được accept; sai email, chưa verify, invalid/expired/revoked/accepted token hoặc user đã là member đều bị từ chối.
- Accept tạo membership và cập nhật accepted state/audit atomically; double accept/concurrent accept chỉ thành công một lần.
- Workspace archived không accept invitation mới; implementation hiện tại revoke pending invitations và ghi audit atomic khi archive.
- `queued`/`sent`/`failed` và `sent_at`/error code tuân thủ CHECK; `sent` chỉ sau provider acceptance; delivery failure không được hiển thị là sent.
- Resend tạo token/hash mới và revoke token cũ; token cũ không còn accept được.
- `record_workspace_invitation_delivery` bị từ chối với `authenticated`/`anon`, chỉ backend `service_role` được phép cập nhật delivery fields.

### Audit

- Mỗi thao tác nhạy cảm có đúng audit event tương ứng.
- Mutation rollback nếu audit insert lỗi.
- Client không INSERT/UPDATE/DELETE audit table; Platform Admin được SELECT audit qua policy riêng.
- Không có token, password, cookie, SMTP secret trong metadata.

Các SQL/pgTAP cases nằm trong `supabase/tests/`; chỉ chạy trên PostgreSQL test target riêng được phê duyệt. Runner mặc định SKIP nếu không cấu hình target. Không chạy các SQL tests trên Supabase Hosted; kết quả thực tế được ghi duy nhất trong `docs/QUALITY-AND-ACCEPTANCE.md`.

## 10. Source map hiện tại

| Trách nhiệm | Nguồn chuẩn |
|---|---|
| Workspace Server Actions | `src/app/actions/workspaces.ts` |
| Workspace list/detail | `src/app/workspaces/` và `src/app/workspace/` |
| Workspace data/RPC/RLS | `supabase/migrations/20261123163755_workspace_core.sql` |
| Invitation schema/RPC | `supabase/migrations/20261124162332_workspace_invitations.sql` |
| Invitation accept page | `src/app/workspace-invitations/accept/page.tsx` |
| Invitation mailer | `src/lib/workspaces/mailer.ts` |
| SQL/pgTAP | `supabase/tests/workspace_core.test.sql` and `supabase/tests/workspace_invitations.test.sql` |
| Node regression | `kiem-thu/nghiem-thu-bao-mat-workspace.test.mjs`, `kiem-thu/email-moi-workspace.test.mjs` |

Các migration chỉ được sửa theo chính sách trong `docs/DATABASE-MIGRATIONS.md`; không sửa migration đã áp dụng. Tên file test không gắn patch version/ngày.

## 11. Vận hành và acceptance còn lại

- User/Owner/Member/Viewer permission E2E cần tài khoản thử nghiệm riêng.
- Wrong-email, unverified, expired, revoked, replay và resend rotation cần PostgreSQL test target tách biệt.
- Normal invitation SMTP delivery/acceptance đã được người dùng xác nhận; điều đó không thay thế negative-case acceptance.
- Archive/restore, ownership transfer và member removal có source/SQL regression coverage; không tự tạo Workspace/membership trên Production để kiểm tra.
- Kết quả mới nhất và mọi `NOT RUN` được quản lý duy nhất trong `docs/QUALITY-AND-ACCEPTANCE.md`.

## Quy tắc duy trì tài liệu

Đây là đặc tả nghiệp vụ chi tiết cho Workspace/Invitation. Trạng thái triển khai và bằng chứng acceptance chỉ cập nhật trong `docs/QUALITY-AND-ACCEPTANCE.md`. Khi source hoặc schema thay đổi, cập nhật nội dung nghiệp vụ ở đây nếu quy tắc thực sự thay đổi; không thêm báo cáo QA hoặc handoff theo từng patch/ngày.


## 12. Xác nhận thao tác membership và invitation trong giao diện

Các thao tác có thể làm mất quyền truy cập hoặc vô hiệu hóa liên kết cần một xác nhận tường minh trước khi thực hiện:

- Gỡ Member/Viewer: Owner phải đánh dấu xác nhận gỡ thành viên khỏi Workspace.
- Resend invitation: Owner phải xác nhận việc tạo token/link mới; thao tác này thu hồi hiệu lực link cũ và gửi một lời mời mới.
- Revoke invitation: Owner phải xác nhận thu hồi; link hiện tại không thể tiếp tục được chấp nhận.
- Server Action kiểm tra đúng confirmation field trước khi gọi RPC hoặc bắt đầu luồng gửi email. Thiếu xác nhận thì trả về `confirmation-required`, không gọi mutation/email.
- Đây là lớp bảo vệ chống thao tác nhầm, không thay thế kiểm tra actor, Workspace scope, role và invariant bên trong RPC/database.

Giao diện dùng nhãn tiếng Việt cho invitation lifecycle (`pending`, `accepted`, `revoked`, `expired`) và delivery (`queued`, `sent`, `failed`). `sent` chỉ có nghĩa nhà cung cấp email đã chấp nhận yêu cầu gửi; không khẳng định thư đã vào inbox. Mã lỗi delivery hiển thị qua mô tả đã sanitize, không phơi raw SMTP response.
