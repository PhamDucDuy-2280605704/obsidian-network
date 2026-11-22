# Nguyên tắc bảo mật — trạng thái thiết kế

Module Public Home hiện không xử lý thông tin đăng nhập, không có form thu thập dữ liệu và không gọi backend. Tài liệu này mô tả nguyên tắc kiến trúc dự kiến, không xác nhận backend hoặc RLS đã được triển khai.

- Xác thực và phân quyền được kiểm tra ở phía server; RLS là lớp bảo vệ database.
- Platform Admin tách khỏi role Owner/Admin/Member/Viewer ở cấp Workspace.
- Mỗi Workspace có một Owner; transfer atomic; không thể loại bỏ Owner cuối.
- Dữ liệu giữa Workspace được cô lập theo membership.
- Không tin role hoặc user metadata do client tự gửi.
- Service-role key chỉ được dùng ở server trong phạm vi tối thiểu, không bao giờ đưa vào client.
- Invitation chỉ lưu token hash, mặc định hết hạn sau 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Archive giữ dữ liệu, không tự động physical-delete trong release hiện tại; archived Workspace chặn ordinary writes/invitations.
- Account deletion là request/review/fulfil; submit không xóa ngay. Chỉ Platform Admin được xử lý trạng thái nội bộ; phải preflight Owner transfer, retention/legal hold và audit trước fulfil.
- Audit logs/security events dùng trusted write path, append-only và không chứa password, token, cookie hoặc secret.
- Thao tác nhạy cảm cần xác nhận, kiểm tra quyền và ghi audit phù hợp.
- Không thu thập dữ liệu không cần thiết; không bật analytics bên thứ ba mặc định.

Các mục trên cần được triển khai và kiểm thử trong module tương ứng trước khi được mô tả là tính năng đã hoạt động. Chi tiết retention, anonymization, deletion và backup phải được phê duyệt trước migration/production.
