# QA Acceptance Plan — OBSIDIAN NETWORK

- **Phiên bản:** 26/12/2026
- **Baseline source:** `d048a0dc49d15d10944eaf0110ef908f8fb32cc5`
- **Mục tiêu:** định nghĩa acceptance trước khi chạy các hành trình có mutation hoặc side effect.

## Quy tắc an toàn bắt buộc

- Không dùng tài khoản người dùng thật làm fixture.
- Không gửi email thử nghiệm tới người dùng thật.
- Không tạo/xóa Auth user, invitation, Workspace, notification hoặc account deletion request trên Supabase Hosted nếu chưa có phê duyệt rõ ràng.
- Account deletion là destructive: chỉ được thử trên tài khoản thử nghiệm riêng và sau khi xác nhận rõ target, hậu quả và khả năng khôi phục.
- Không chạy migration hoặc SQL write để phục vụ acceptance.
- Nếu chưa có môi trường thử nghiệm được phê duyệt, dừng trước bước mutation; ghi `NOT RUN` thay vì tự ý thực hiện.
- Không ghi credentials, token raw, confirmation URL hoặc dữ liệu cá nhân vào log.

## 1. User/Admin session separation

| Case | Thao tác | Kỳ vọng |
|---|---|---|
| AUTH-01 | Guest mở route User private | Chuyển login hoặc fail-closed |
| AUTH-02 | User thông thường gọi Admin API | 403/401, không có Admin session |
| AUTH-03 | Platform Admin thử User Portal | Bị từ chối theo portal policy |
| AUTH-04 | Login User và Admin ở browser context riêng | Cookie/session không dùng chéo |
| AUTH-05 | Logout một portal | Không đăng xuất nhầm portal còn lại |

Trạng thái bằng chứng hiện có: Browser Permission E2E 18/18 PASS do người dùng cung cấp 25/12. Chưa coi các hành trình email và mutation đã được test.

## 2. Workspace permissions

| Case | Thao tác | Kỳ vọng |
|---|---|---|
| WS-01 | Owner xem và quản trị Workspace mình sở hữu | Được phép theo role |
| WS-02 | Member/Viewer thực hiện Owner-only mutation | Bị từ chối ở server/database |
| WS-03 | Owner Workspace A sửa membership Workspace B | Bị từ chối |
| WS-04 | Chuyển Owner | Atomic; luôn đúng một Owner |
| WS-05 | Gỡ Member | Chỉ xóa membership trong Workspace đó; Auth user/profile và membership khác còn nguyên |
| WS-06 | Archive Workspace | Giữ dữ liệu, revoke invitation pending và ghi audit |
| WS-07 | Restore Workspace | Chỉ role được phép, có audit |

## 3. Invitation email flow

**Preconditions:** hai tài khoản thử nghiệm độc lập, email inbox kiểm thử, sender/provider đã cấu hình và môi trường mutation được duyệt.

1. Owner tạo invitation với role Member hoặc Viewer.
2. Xác minh delivery status phản ánh kết quả gửi thật.
3. Người nhận đúng email đã xác minh mở link.
4. Accept thành công đúng một lần.
5. Thử wrong-email, unverified email, expired token, revoked token và replay.
6. Kiểm tra role được cấp, Workspace scope, audit và membership chính xác.
7. Kiểm tra failure/retry không tạo membership sai hoặc báo sent khi email thất bại.

**Không chạy** khi chỉ có tài khoản/email production thông thường hoặc chưa được cho phép tạo dữ liệu Hosted.

## 4. System notifications

**Preconditions:** Platform Admin test account; recipient test account; chấp thuận tạo dữ liệu test.

1. Gửi broadcast với nội dung test rõ ràng.
2. User đủ điều kiện nhìn thấy broadcast.
3. Gửi notification tới một user cụ thể.
4. Recipient mục tiêu thấy; user khác không thấy.
5. Mark read chỉ thay đổi read marker của chính recipient.
6. Admin xóa notification bằng thao tác xác nhận.
7. Kiểm tra read marker cascade và audit event atomic.
8. Kiểm tra invalid user ID, invalid content và non-admin attempt.

Không gửi nội dung thử nghiệm tới toàn bộ người dùng thật. Không thử broadcast trên production Hosted nếu chưa được phê duyệt cụ thể.

## 5. Account deletion

Đây là luồng destructive và phải có approval riêng.

1. Dùng tài khoản thử nghiệm riêng, không dùng tài khoản thật của người dùng.
2. Submit request; xác minh request ban đầu không xóa Auth user.
3. Kiểm tra resend cooldown và expiry 30 phút.
4. GET confirmation chỉ hiển thị form, không mutate.
5. POST explicit consent mới consume token.
6. Kiểm tra wrong/expired/replayed token.
7. Kiểm tra Auth deletion failure do membership hoặc Platform Admin invariant.
8. Sau Auth deletion thành công, kiểm tra FK detach và service-role finalizer.
9. Kiểm tra finalizer idempotent và reconciliation `ok-untracked`.
10. Ghi nhận rằng không có Admin review/approve/reject queue trong source hiện tại.

Không thực hiện bước xóa Auth user cho tới khi có phê duyệt rõ ràng đối với tài khoản test cụ thể.

## 6. Responsive và accessibility

- Viewports tối thiểu: 320px, 375px, 768px, 1024px và desktop.
- Kiểm tra User Portal, Admin Portal, Auth, Dashboard, Workspace, Notifications và form nhạy cảm.
- Keyboard-only navigation, focus visible, accessible names, labels, error announcements và contrast.
- Kiểm tra text tiếng Việt dài, email/slug dài, tables, overflow ngang, loading/empty/error/unauthorized/404.

## 7. Release evidence cần lưu

Mỗi run cần ghi:

- Commit SHA và branch.
- Browser/OS/viewport.
- Tài khoản test dạng alias, không lưu password/token.
- Môi trường và project target.
- Kết quả PASS/FAIL/SKIP/NOT RUN.
- Screenshot/log đã redacted.
- Dữ liệu test tạo ra và cách cleanup đã được phê duyệt.
- Không ghi nhận production acceptance nếu mới chạy localhost hoặc source tests.

## Trạng thái tại checkpoint 26/12

- Session/permission read E2E: 18/18 PASS theo output người dùng ngày 25/12.
- Invitation email flow: NOT RUN trong checkpoint hiện tại.
- System notification mutation acceptance: NOT RUN trong checkpoint hiện tại.
- Account deletion browser/email acceptance: NOT RUN trong checkpoint hiện tại.
- Responsive/accessibility full-route acceptance: NOT RUN trong checkpoint hiện tại.
