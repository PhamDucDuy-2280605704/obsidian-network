# RPC caller và trust-boundary audit

## Chạy

```powershell
node .\scripts\rpc-callsite-audit.mjs --output 'D:\Dowloads\obsidian-network-rpc-callsite-audit.md'
```

Scanner đọc tĩnh source trong `src/` và source migrations. Nó liệt kê `.rpc()` callsites, phân loại file theo Next.js directive/path, phát hiện đối số động, so sánh tên RPC với public `SECURITY DEFINER` functions và báo các function callable bởi `authenticated` không thấy caller tĩnh.

## Diễn giải

- `.rpc()` trong module có `use client` hoặc đối số động làm scanner trả exit code 1, yêu cầu review trước khi coi batch validation là xanh.
- Không thấy caller trong `src/` không chứng minh function không dùng; caller có thể ở hệ thống ngoài, wrapper không tĩnh hoặc runtime khác.
- Name matching không xác minh overload signature hoặc nội dung tham số.
- Server Action/Route Handler/Server Component là phân loại tĩnh dựa trên directive và file path; vẫn phải đọc code đầy đủ để xác minh session, actor, tenant/resource scope và error handling.
- ACL source chỉ là evidence theo migration; không thay thế catalog check trên Supabase Hosted.

Scanner không đọc `.env`, không tạo Supabase client, không gọi mạng, không chạy SQL, không sửa grants/RLS/Auth hay dữ liệu.
