# Local Baseline

Ngày xác minh theo output người dùng cung cấp: 21/11/2026.

- Supabase Local reset với `npx supabase db reset --no-seed`: thành công.
- `public_table_count`: 0.
- `npx supabase migration list`: không có migration version ở Local hoặc DB.
- Database target hiển thị là local stack `127.0.0.1:54322`.
- Không có thao tác `--remote`.

Các tài liệu kiến trúc được cập nhật sau baseline này, nhưng không tạo hoặc apply migration nên baseline không bị thay đổi bởi gói chỉnh tài liệu. Kiểm tra lại target/local status trước lần migration đầu tiên.

## Bổ sung trạng thái Module 2 — 23/11/2026

Theo kết quả và output người dùng cung cấp sau baseline 21/11/2026:

- Hai migration Auth có trong source đã được apply trên Supabase Local; `npx supabase migration list` ghi nhận backfill migration applied.
- DB tests Local: 55/55 PASS ở lượt trước; backfill SQL regression: 6/6 PASS.
- Integrity audit Local ở lần kiểm tra trước: `auth_users = 3`, `profiles = 3`, `missing_profiles = 0`, `orphan_profiles = 0`, `invalid_display_names = 0`, `duplicate_profile_ids = 0`, `backfill_migration_applied = 1`, `all_integrity_checks_pass = true`.
- Quality runner ngày 23/11 báo `Changed files: 0`; DB tests và Auth E2E được skip ở lượt đó. Unit tests 29/29, ESLint, TypeScript và production build PASS trong lượt gần nhất.

Các kết quả trên áp dụng cho Supabase Local. Chúng không xác nhận Supabase Hosted hoặc Production; không có thao tác remote trong lần kiểm tra được báo cáo.
