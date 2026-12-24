# Nguyên tắc bảo mật — OBSIDIAN NETWORK

Tài liệu này mô tả các ranh giới bảo mật đã có trong source và database, đồng thời phân biệt rõ những phần đã kiểm chứng với phần còn chờ Local E2E/pgTAP. Xem `docs/SECURITY-REVIEW-2026-12-24.md` để biết kết quả audit read-only ngày 24/12/2026.

- Xác thực và phân quyền được kiểm tra ở phía server; RLS là lớp bảo vệ database.
- Platform Admin tách khỏi ba Workspace role Owner/Member/Viewer; được đọc private content của mọi Workspace nhưng không tự có quyền mutation.
- Mỗi Workspace có một Owner; transfer atomic; không thể loại bỏ Owner cuối.
- Dữ liệu Workspace được cô lập theo membership đối với user thông thường; Platform Admin có read-only access toàn nền tảng qua `private.can_read_workspace`. Quyền này không được dùng làm điều kiện cho mutation.
- Không tin role hoặc user metadata do client tự gửi.
- Service-role key chỉ được dùng ở server trong phạm vi tối thiểu, không bao giờ đưa vào client.
- Invitation chỉ lưu token hash, mặc định hết hạn sau 7 ngày và chỉ accept một lần sau khi email đã xác minh khớp.
- Archive giữ dữ liệu, không tự động physical-delete trong release hiện tại; archived Workspace chặn ordinary writes/invitations.
- Account deletion hiện là self-service email confirmation: request không xóa ngay; token hash một lần có hiệu lực 30 phút; GET chỉ hiển thị form, POST xác nhận mới gọi Auth Admin delete. Chưa có Admin review/fulfil queue. Auth deletion bị FK chặn khi tài khoản vẫn là Platform Admin hoặc còn Workspace membership.
- Audit logs/security events dùng trusted write path, append-only và không chứa password, token, cookie hoặc secret.
- Thao tác nhạy cảm cần xác nhận, kiểm tra quyền và ghi audit phù hợp.
- Không thu thập dữ liệu không cần thiết; không bật analytics bên thứ ba mặc định.

Các RPC Workspace/Admin dùng `SECURITY DEFINER` với `search_path=''` và kiểm tra actor/scope trong database. Audit Hosted ngày 24/12/2026 xác nhận 31 public SECURITY DEFINER function được authenticated gọi đều không cho anon gọi và đều pin search_path rỗng; sáu bảng server-managed bật RLS và không cấp ACL trực tiếp cho anon/authenticated. V5 bổ sung finalizer `SECURITY DEFINER` chỉ `service_role` được gọi, và chỉ khi Auth user đã bị detach cùng email confirmation đã được tiêu thụ. Đây là kiểm tra catalog/grant, không thay thế runtime pgTAP/E2E. V4/V5 migration vẫn Local-only; mọi thay đổi retention, deletion và backup cần policy riêng.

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

Module 2 Local QA evidence và trạng thái Hosted được ghi trong docs/QA-REPORT.md; các luồng Auth vẫn cần regression/E2E khi thay đổi code. Không coi catalog inspection là bằng chứng end-to-end.
<!-- OBSIDIAN MODULE 2 SECURITY END -->
