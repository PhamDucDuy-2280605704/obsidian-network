# Database Migration Plan

## Baseline theo output người dùng cung cấp

- `supabase db reset --no-seed`: thành công trên Supabase Local.
- `public_table_count`: 0.
- `supabase migration list`: không có Local hoặc DB versions được liệt kê.
- Database target hiển thị là `127.0.0.1:54322`.
- Không có thao tác `--remote` trong lần reset được báo cáo.

Đây là baseline lịch sử do người dùng cung cấp; cần xác minh lại trên đúng working copy trước khi apply migration mới.

## Migration sequence dự kiến

1. `profiles_and_platform_admins`
2. `workspaces_and_memberships` — bao gồm đúng một Owner/Workspace và archive state.
3. `workspace_invitations` — expiry mặc định 7 ngày, token hash và atomic accept.
4. `notifications_and_preferences`
5. `audit_and_security_events`
6. `account_deletion_requests` — request/review/fulfil state machine, RLS và audit.

Tên file timestamp phải do `npx supabase migration new <name>` tạo; không tự đoán timestamp.

## Validation bắt buộc

Tạo migration → review SQL → apply/reset Supabase Local → inspect schema/constraints/indexes/functions/triggers/policies/grants → pgTAP RLS tests → advisors security/performance → generate TypeScript types → xác nhận types/schema khớp. Không push remote; không chạy reset/test trên Production.

## Gate đã chốt và còn mở

Đã chốt: một Owner/Workspace; archive và giữ dữ liệu, không auto physical-delete trong release hiện tại; invitation 7 ngày; account deletion qua request và controlled review/fulfil.

Còn mở trước khi tạo migration: slug mutability/canonicalization; invitation email provider; notification types/preferences; trusted Platform Admin bootstrap; account deletion SLA, session policy trong thời gian chờ, data disposition/anonymization, legal hold, backup retention và xử lý account đang là Owner/Platform Admin cuối cùng; grant/policy cho reviewer và audit visibility.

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

Script Module 2 không chạy `db reset`, `migration up`, `db push` hoặc bất kỳ lệnh remote nào. Trước khi apply cần xác nhận `npx supabase status` chỉ Local và kiểm tra migration list; apply/test RLS theo CLI help của Supabase CLI đang cài.
<!-- OBSIDIAN MODULE 2 MIGRATION STATUS END -->
