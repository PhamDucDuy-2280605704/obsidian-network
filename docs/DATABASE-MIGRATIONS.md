# Database Migration Plan

## Baseline theo output người dùng cung cấp

- `supabase db reset --no-seed`: thành công trên Supabase Local.
- `public_table_count`: 0.
- `supabase migration list`: không có Local hoặc DB versions được liệt kê.
- Database target hiển thị là `localhost:54322`.
- Không có thao tác `--remote` trong lần reset được báo cáo.

Đây là baseline lịch sử do người dùng cung cấp; cần xác minh lại trên đúng working copy trước khi apply migration mới.

## Migration đã triển khai và trình tự còn lại

Đã có trong source và được người dùng xác nhận apply trên Supabase Local:

1. `20261122131621_profiles_and_account_deletion_requests.sql` — `profiles`, `account_deletion_requests`, trigger, grants và RLS.
2. `20261122155346_backfill_existing_user_profiles.sql` — backfill profile cho Auth users cũ, không ghi đè profile đã có.

Module 4 migration source và Local history:

1. `20261123163755_workspace_core.sql` — `workspaces`, `workspace_members` (owner/member/viewer), `workspace_audit_logs`, RLS, grants và RPC; người dùng đã xác nhận version này có trong Local migration history.
2. `20261124162332_workspace_invitations.sql` — tạo invitation, append FK cho audit, RPC accept/revoke/resend/list, delivery bookkeeping và archive cascade. Người dùng đã xác nhận version này có trong Local migration history.

Sau Module 4, source Module 5 hiện có migration:

1. `20261125130000_in_app_notifications.sql` — `platform_admins` tối thiểu (không có client bootstrap), helper read authorization, read-only Platform Admin RLS, `workspace_notification_events`, personal `notifications`, `notification_preferences`, audit trigger, inbox RPC. Source đã được tạo; chờ apply/pgTAP trên Supabase Local. Registry `platform_admins` chưa có trusted bootstrap/UI.
2. `admin_audit_logs` và `security_events`.
3. Mở rộng account deletion request cho review/fulfil chỉ sau khi hoàn tất policy retention, anonymization và audit.

Tên file timestamp phải do `npx supabase migration new <name>` tạo; không tự đoán timestamp. Hướng dẫn local SMTP và migration order Module 4 xem `MODULE-4-LOCAL-SETUP.md`.

## Validation bắt buộc

Review SQL → apply migrations trên Supabase Local (không reset database trừ khi có yêu cầu riêng và backup phù hợp) → inspect schema/constraints/indexes/functions/triggers/policies/grants → pgTAP RLS tests → advisors security/performance → generate TypeScript types → xác nhận types/schema khớp. Không push remote; không chạy reset/test trên Production.

## Gate đã chốt và còn mở

Đã chốt: một Owner/Workspace; archive và giữ dữ liệu, không auto physical-delete trong release hiện tại; invitation 7 ngày; account deletion qua request và controlled review/fulfil.

Slug mutability/canonicalization đã được chốt và triển khai trong 4A. Invitation provider code và Local SMTP port có trong working tree; cần nghiệm thu trên Mailpit. Còn mở cho các module sau: trusted Platform Admin bootstrap/UI và quản trị admin; admin_audit_logs/security_events; account deletion SLA, session policy trong thời gian chờ, data disposition/anonymization, legal hold, backup retention và xử lý account đang là Owner/Platform Admin cuối cùng; grant/policy cho reviewer.

## Migration safety

- Mọi public table phải bật RLS và có policies rõ trong migration tạo bảng.
- Rà soát grant riêng với RLS; không cấp quyền rộng chỉ dựa vào `authenticated`.
- UPDATE policy cần cả điều kiện đọc/`USING` và ghi/`WITH CHECK`.
- Mọi function nhạy cảm phải review `SECURITY INVOKER`/`DEFINER`, `search_path`, grants và validation `auth.uid()`; tránh `SECURITY DEFINER` nếu không cần.
- Không tạo seed giả hoặc credential mẫu có thể bị hiểu là production.

<!-- OBSIDIAN MODULE 2 MIGRATION STATUS START -->

## Module 2 Auth migration

Migration `profiles_and_account_deletion_requests` được tạo bằng `supabase migration new` và nằm trong `supabase/migrations/`.

- `profiles`: Auth user profile, trigger tạo display name, RLS SELECT/UPDATE own row.
- `account_deletion_requests`: user chỉ INSERT/SELECT request của mình; status do trusted admin path trong module sau quản lý; unique index chặn nhiều request đang mở.
- `supabase/tests/auth_rls.test.sql`: pgTAP kiểm tra profile isolation, own-row update, own request insert và cross-user denial.

Hai migration Module 2 đã được người dùng xác nhận apply trên Supabase Local. Các lần apply/test là thao tác Local có kiểm soát; quality runner thông thường không chạy `db reset`, `db push` hoặc lệnh remote. Với migration mới, trước khi apply phải xác nhận `npx supabase status` chỉ Local và kiểm tra migration list; chạy pgTAP/RLS trên Local.
<!-- OBSIDIAN MODULE 2 MIGRATION STATUS END -->

## Trạng thái hiện tại — 23/11/2026

Hai migration trong source đã được người dùng xác nhận applied trên Supabase Local:

1. `20261122131621_profiles_and_account_deletion_requests.sql`
2. `20261122155346_backfill_existing_user_profiles.sql`

Bằng chứng người dùng cung cấp: 55/55 Supabase DB tests PASS trên Local ở lượt trước; backfill SQL regression 6/6 PASS; integrity audit trước đó có 3 Auth users, 3 profiles, không thiếu/orphan profile, không có display name không hợp lệ và migration backfill được ghi nhận applied. Đây là bằng chứng Local, không phải Hosted/Production.

Dashboard foundation không thêm migration hoặc thay đổi schema. Module 4 đã có source migration Workspace core và invitation trong working tree; cả hai phải được apply/pgTAP trên Supabase Local trong đợt nghiệm thu cuối. Migration Module 5 hiện có trong source: `20261125130000_in_app_notifications.sql`; migration này tạo registry `platform_admins` read-only ở database nhưng không triển khai trusted bootstrap UI/workflow. Admin audit vẫn thuộc module sau. Không dùng `--remote`, không chạy `db reset` trong quality runner.
