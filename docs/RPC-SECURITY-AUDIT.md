# Rà soát RPC SECURITY DEFINER (source-only)

## Mục tiêu

Tạo inventory có thể lặp lại cho các hàm `SECURITY DEFINER` được khai báo trong `supabase/migrations/`, ghép với các câu lệnh `GRANT`/`REVOKE` tường minh theo function signature và dò caller `.rpc()` trong `src/`.

## Chạy báo cáo

```powershell
node .\scripts\security-definer-rpc-audit.mjs --output 'D:\Dowloads\obsidian-network-rpc-security-audit.md'
```

Không có `--output`, báo cáo Markdown được in ra Terminal. Scanner chỉ đọc migration và source code; không kết nối mạng, không đọc `.env`, không mở Supabase client, không chạy SQL và không thay đổi database, grants, RLS hoặc Auth.

## Giới hạn quan trọng

- Đây là inventory của source migrations, không phải catalog thực tế của Supabase Hosted.
- Chỉ ghi nhận GRANT/REVOKE per-function mà scanner phân tích được. ACL kế thừa/default hoặc quyền thay đổi trực tiếp ngoài source migration có thể không được phản ánh; trạng thái thiếu dữ kiện phải đọc là `Chưa xác định`, không phải `DENY`.
- Dấu hiệu `auth.uid()`, helper Platform Admin hoặc Workspace chỉ là hint để định hướng review. Regex không chứng minh hàm đã kiểm tra đầy đủ actor, resource, tenant, invariants hoặc lỗi cạnh tranh.
- Function overload được phân biệt theo signature. Không đánh giá quyền chỉ bằng tên function.
- Không tự động thu hồi EXECUTE, thay đổi function, sinh migration, chạy `db push` hoặc truy cập Supabase Hosted.

## Quy trình review

1. Ưu tiên RPC `authenticated = Có` nhưng không có caller trong `src/`, hoặc không phát hiện guard hint.
2. Đọc toàn bộ function body, Server Action/API caller, RLS/policy và SQL tests.
3. Xác minh ACL thực tế trên target Hosted bằng truy vấn catalog chỉ đọc, có so sánh với source.
4. Chỉ đề xuất thay đổi grant khi đã xác định rõ mọi caller hợp lệ và test negative authorization theo từng RPC.
