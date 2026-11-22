# Local Baseline

Ngày xác minh theo output người dùng cung cấp: 21/11/2026.

- Supabase Local reset với `npx supabase db reset --no-seed`: thành công.
- `public_table_count`: 0.
- `npx supabase migration list`: không có migration version ở Local hoặc DB.
- Database target hiển thị là local stack `127.0.0.1:54322`.
- Không có thao tác `--remote`.

Các tài liệu kiến trúc được cập nhật sau baseline này, nhưng không tạo hoặc apply migration nên baseline không bị thay đổi bởi gói chỉnh tài liệu. Kiểm tra lại target/local status trước lần migration đầu tiên.
