# Nguyên tắc bảo mật — OBSIDIAN NETWORK

Tài liệu này mô tả các ranh giới bảo mật trong source và database. Đối chiếu gần nhất: `docs/SECURITY-REVIEW-2026-12-25.md`.

- Xác thực và phân quyền được kiểm tra ở server; RLS và RPC là lớp bảo vệ database.
- Platform Admin tách khỏi ba Workspace role Owner/Member/Viewer. Admin được đọc private content của mọi Workspace; quyền đọc không tự cấp quyền gọi mutation Workspace-owner. Một số thao tác vận hành Admin, như archive/restore từ Admin Portal, là trusted Admin actions riêng có authorization và audit.
- Mỗi Workspace có đúng một Owner; transfer atomic; không thể loại bỏ Owner cuối.
- Dữ liệu Workspace user thông thường được cô lập theo membership. Không tin role hoặc user metadata do client tự gửi.
- User Portal và Admin Portal dùng cookie/session riêng. Browser chỉ dùng Supabase publishable key; service-role key chỉ dùng ở server, không đưa vào client, `NEXT_PUBLIC_*`, source control hoặc log.
- Invitation chỉ lưu token hash, mặc định hết hạn sau 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Archive giữ dữ liệu, không physical-delete; pending invitations bị revoke trong transaction; archived Workspace chặn ordinary writes/invitations.
- Account deletion là self-service email confirmation: request không xóa ngay; token hash một lần có hiệu lực 30 phút, resend cooldown 2 phút; GET chỉ hiển thị form, POST xác nhận mới gọi Auth Admin delete. Không có Admin review/approval queue trong source hiện tại.
- Auth deletion có thể bị FK/invariant chặn khi tài khoản còn Workspace membership hoặc còn Platform Admin. Sau Auth deletion thành công, RPC `complete_account_deletion_request(uuid)` chỉ được `service_role` gọi để finalize retained request và clear token metadata.
- Notification inbox, read markers và preferences là dữ liệu riêng của recipient; Platform Admin không đọc inbox/preferences của người khác chỉ vì có quyền nền tảng.
- Tạo/xóa system notification phải ghi audit cùng transaction qua server-only RPC; không báo thành công khi audit bắt buộc thất bại.
- Audit không lưu password, token, cookie hoặc secret.

## Kết quả catalog review Hosted ngày 25/12/2026

Read-only inspection trên `bgmyndhwlkglqrvfunsx`:

- 36 public `SECURITY DEFINER` functions; 36/36 pin empty `search_path`.
- 0 function cho `anon` EXECUTE; 0 function có `PUBLIC EXECUTE`.
- 31 function có `authenticated` EXECUTE; đây là RPC entry points cần actor/scope check trong function và không tự động đồng nghĩa vulnerability.
- `admin_create_system_notification`, `admin_delete_system_notification`, `complete_account_deletion_request`: chỉ `service_role` EXECUTE; không cho `anon`, `authenticated` hoặc `PUBLIC`.
- 6 bảng RLS-enabled/no direct policy được Supabase Advisor nêu; catalog xác nhận anon/authenticated không có SELECT/INSERT/UPDATE/DELETE trực tiếp. Đây là server-managed/RPC-managed tables theo thiết kế hiện tại.
- Advisor hiện ghi nhận Leaked Password Protection disabled và 8 unused-index notices. Không tự thay Auth settings, không revoke grants hàng loạt và không drop indexes chỉ để xóa cảnh báo.

Catalog review là bằng chứng về cấu hình/grants tại thời điểm kiểm tra, không thay thế kiểm thử nhánh authorization, pgTAP hoặc browser E2E. Không có database write được thực hiện trong lượt review này.
