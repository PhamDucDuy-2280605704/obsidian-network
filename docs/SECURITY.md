# Nguyên tắc bảo mật — trạng thái thiết kế

Module Public Home hiện không xử lý thông tin đăng nhập, không có form thu thập dữ liệu và không gọi backend. Tài liệu này mô tả nguyên tắc kiến trúc dự kiến, không xác nhận backend hoặc RLS đã được triển khai.

- Xác thực và phân quyền được kiểm tra ở phía server; RLS là lớp bảo vệ database.
- Platform Admin tách khỏi ba Workspace role Owner/Member/Viewer; được đọc private content của mọi Workspace nhưng không tự có quyền mutation.
- Mỗi Workspace có một Owner; transfer atomic; không thể loại bỏ Owner cuối.
- Dữ liệu Workspace được cô lập theo membership đối với user thông thường; Platform Admin có read-only access toàn nền tảng qua `private.can_read_workspace`. Quyền này không được dùng làm điều kiện cho mutation.
- Không tin role hoặc user metadata do client tự gửi.
- Service-role key chỉ được dùng ở server trong phạm vi tối thiểu, không bao giờ đưa vào client.
- Invitation chỉ lưu token hash, mặc định hết hạn sau 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Archive giữ dữ liệu, không tự động physical-delete trong release hiện tại; archived Workspace chặn ordinary writes/invitations.
- Account deletion là request/review/fulfil; submit không xóa ngay. Chỉ Platform Admin được xử lý trạng thái nội bộ; phải preflight Owner transfer, retention/legal hold và audit trước fulfil.
- Audit logs/security events dùng trusted write path, append-only và không chứa password, token, cookie hoặc secret.
- Thao tác nhạy cảm cần xác nhận, kiểm tra quyền và ghi audit phù hợp.
- Không thu thập dữ liệu không cần thiết; không bật analytics bên thứ ba mặc định.

Các mục Module 4 được triển khai trong working tree bằng RPC có `SECURITY DEFINER`, `search_path=''`, RLS, grants tối thiểu, token hash và server-only email delivery. Chưa nghiệm thu runtime cho tới khi migration/pgTAP và end-to-end Local QA đạt. Chi tiết retention, anonymization, deletion và backup phải được phê duyệt trước migration/production.

<!-- OBSIDIAN MODULE 2 SECURITY START -->

## Authentication implementation controls

- Dùng cookie-backed SSR/PKCE; Proxy refresh session với `getClaims()`, protected Server Components xác minh user bằng `getUser()` trước khi đọc dữ liệu.
- Callback chỉ chấp nhận các destination nội bộ cố định; không dùng query `next` tùy ý làm open redirect.
- Password không lưu trong source/database public; chỉ gửi trực tiếp tới Supabase Auth qua SDK.
- User metadata chỉ chứa display name; không dùng metadata do user chỉnh sửa để quyết định role hoặc quyền truy cập.
- Browser chỉ dùng Supabase publishable key. Không có service/secret key trong client, `NEXT_PUBLIC_` hoặc repository.
- Profile policy giới hạn SELECT/UPDATE theo `auth.uid()`; account deletion request policy giới hạn SELECT/INSERT theo `auth.uid()`. Client không được UPDATE/DELETE request hoặc tự chuyển status sang fulfilled.
- Auth pages và account pages không được index. Auth callback dùng `Cache-Control: private, no-store`; cookie refresh headers từ `@supabase/ssr` được giữ trên Proxy response. Protected Server Components xác minh bằng cookies nên không được đưa vào static/shared cache.
- Email confirmation bật trong Supabase Local; reset password yêu cầu PKCE recovery session.

Module 2 chưa được nghiệm thu cho tới khi migration chạy trên Local, pgTAP RLS test đạt và xác minh email qua Mailpit.
<!-- OBSIDIAN MODULE 2 SECURITY END -->
