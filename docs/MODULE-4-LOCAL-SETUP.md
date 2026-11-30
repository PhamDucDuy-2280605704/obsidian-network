# Module 4 — Thiết lập Supabase Local và email invitation

Tài liệu này áp dụng cho Supabase CLI v3 và Module 4 Workspace. Chỉ sử dụng Supabase Local.

## 1. Cấu hình Local SMTP

`supabase/config.toml` cần có đúng một block:

```toml
[local_smtp]
enabled = true
port = 54324
smtp_port = 54325
```

Source Module 4 đã bật `smtp_port = 54325`. Supabase Local dùng cổng 54324 cho trang web xem email và 54325 cho SMTP. Thay đổi cấu hình cổng cần restart stack; `supabase stop` giữ dữ liệu Local, không dùng `supabase db reset`.

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npx supabase stop
npx supabase start
```

Mở Mailpit tại `http://127.0.0.1:54324` để xem invitation email. Email Local chỉ được capture trong môi trường kiểm thử, không gửi ra địa chỉ thật.

## 2. Biến môi trường `.env.local`

Giữ nguyên hai biến public Supabase đã có trong `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key-local-hien-co>
```

Bổ sung biến server-only cho Module 4:

```dotenv
SUPABASE_SERVICE_ROLE_KEY=<service-role-key-local>
WORKSPACE_APP_URL=http://localhost:3000
WORKSPACE_EMAIL_PROVIDER=local-smtp
WORKSPACE_SMTP_HOST=127.0.0.1
WORKSPACE_SMTP_PORT=54325
WORKSPACE_SMTP_FROM_EMAIL=no-reply@obsidian.local
WORKSPACE_SMTP_FROM_NAME=OBSIDIAN NETWORK
```

- Lấy key từ output `npx supabase status` trên máy anh. Không gửi key lên chat, không chụp màn hình có key và không thêm `NEXT_PUBLIC_` vào biến service-role.
- Không commit `.env.local`, `supabase/.temp`, service-role key, JWT secret hoặc database URL.
- Sau khi sửa `.env.local`, restart Next.js dev server để nạp environment mới.

## 3. Luồng kiểm tra invitation Local

1. Đăng nhập bằng tài khoản có email đã xác minh và là Owner của Workspace active.
2. Tạo invitation với email kiểm thử và role Member hoặc Viewer.
3. Mở Mailpit, kiểm tra email và đường dẫn accept; không copy raw token vào log hoặc issue.
4. Đăng nhập bằng user có email trùng chính xác và đã xác minh, rồi accept.
5. Kiểm tra role membership, trạng thái accepted và audit event.
6. Thử resend, xác nhận link cũ không còn hiệu lực; thử revoke, wrong-email, unverified account và replay.

`delivery_status = sent` chỉ có nghĩa provider đã chấp nhận yêu cầu gửi, không chứng minh email đã tới inbox. Nếu response gửi email thất bại, invitation lưu trạng thái failed để Owner resend bằng token mới.

## 4. Cấu hình production (chỉ khi triển khai production sau này)

Production không dùng local SMTP. Adapter hiện hỗ trợ Resend REST API, cần các biến server-only:

```dotenv
WORKSPACE_APP_URL=https://<domain-da-xac-minh>
WORKSPACE_EMAIL_PROVIDER=resend
RESEND_API_KEY=<resend-api-key>
WORKSPACE_INVITATION_FROM_EMAIL=OBSIDIAN NETWORK <no-reply@<domain-da-xac-minh>>
```

Phải xác minh sender/domain ở Resend, quản lý API key trong secret manager của môi trường triển khai và cấu hình HTTPS. Không bật Resend trong local QA; không dùng key production cho thử nghiệm.

## 5. Migration và final QA

Patch Module 4 dùng `npx supabase migration new workspace_invitations` để CLI tạo timestamp 4B, sau đó chép SQL template vào file migration đó. CLI v3 mặc định nhắm Supabase Local; script vẫn dùng cờ `--local` tường minh cho package CLI 3.2.0 đang pin. Sau khi source patch được áp dụng, final QA script sẽ:

- xác nhận branch `master` và Supabase target Local;
- apply pending migrations bằng `npx supabase migration up --local` (không reset);
- chạy pgTAP bằng `npx supabase test db --local`;
- chạy lint, typecheck, Node tests, production build và smoke tests.

Không chạy bất kỳ lệnh `--remote`, `db push`, `db reset`, Git commit hoặc Git push từ các script này. Anh tự xem output cuối và tự thao tác Git sau khi nghiệm thu.

## 6. Manual acceptance sau automated QA

Dùng hai tài khoản Auth riêng biệt, email đã xác minh; không dùng cùng một tài khoản cho Owner và invitee.

1. Owner tạo Workspace, đổi tên/mô tả/slug; kiểm tra Dashboard, danh sách và switcher phản ánh cùng một Workspace.
2. Owner mời email thử nghiệm với Member, mở Mailpit `http://127.0.0.1:54324`, kiểm tra link; invitee đăng nhập bằng đúng email đã xác minh và accept. Xác nhận membership và role trong UI.
3. Thử wrong-email, email chưa xác minh, token replay, resend (link cũ phải hỏng), revoke và invitation hết hạn. Không được tự nâng role thành Owner từ invitation.
4. Với Member và Viewer, thử trực tiếp các route/action quản trị; cả hai phải bị DB RPC từ chối, không chỉ ẩn nút. Owner được đổi role Member ↔ Viewer, remove member và transfer Owner. Sau transfer, Owner cũ phải là Member.
5. Thử truy cập Workspace khác bằng UUID đã biết nhưng không có membership; server phải trả 404/denial và không có dữ liệu. Platform Admin không có membership vẫn đọc được Workspace qua RLS; phải xác nhận chỉ SELECT được và không có mutation quyền Owner.
6. Archive: pending invitations bị revoke atomically; ghi thông thường bị khóa. Restore chỉ mở lại Workspace, không hồi sinh invitation cũ.
7. Dùng Dashboard, Workspace list, detail và switcher ở desktop/mobile; kiểm tra tab Tổng/Đang hoạt động/Đã lưu trữ, search theo tab, bàn phím Escape, click ra ngoài, focus và không tràn nội dung.

Automated pgTAP không mô phỏng nhiều phiên đồng thời. Race test cho hai lệnh transfer hoặc accept/archive đồng thời vẫn là kiểm tra bổ sung cần thực hiện trước production nếu hệ thống có nhiều thao tác cùng Workspace.
