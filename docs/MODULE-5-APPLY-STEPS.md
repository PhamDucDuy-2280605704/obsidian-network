# Module 5 — Apply và nghiệm thu trên Supabase Local

## Phạm vi patch

Giải nén `obsidian-t5-module5-patch.zip` vào thư mục gốc repository, giữ nguyên cấu trúc `src/`, `supabase/`, `tests/`, `docs/`. Patch chỉ ghi các file Module 5 và các tài liệu RBAC liên quan; không chứa `.env*`, `.git`, `node_modules`, `.next` hoặc `supabase/.temp`.

## Apply migration

Từ PowerShell tại project root:

```powershell
npx supabase migration list --local
npx supabase db push --local
```

Không chạy `supabase db reset`; migration phải được apply tăng dần trên Local hiện tại.

## Kiểm thử database và ứng dụng

```powershell
npx supabase test db supabase/tests/workspace_notifications.test.sql
npm run lint
npm run typecheck
npm test
npm run build
```

Chỉ khởi động `npm run dev` khi lệnh build kết thúc thành công. Không chạy migration/test trên Hosted hoặc Production trong bước này.

## Kiểm tra thủ công sau khi QA tự động PASS

1. Đăng nhập một user nhận invitation đã tồn tại trong `auth.users`; xác nhận notification `invitation_received` xuất hiện.
2. Đăng nhập người gửi invitation; xác nhận `invitation_accepted` xuất hiện khi người được mời accept.
3. Owner đổi role/remove member/transfer Owner; xác nhận đúng recipient nhận security notice dù tắt hai preference thông thường.
4. Mở `/notifications`, lọc, tải trang tiếp, mark one và mark all; xác nhận unread count ở Dashboard đổi theo.
5. Mở `/notifications/preferences`, lưu từng tổ hợp checkbox và xác nhận hoạt động invitation/workspace thông thường được bật/tắt đúng.
6. Xác minh Platform Admin được cấp qua trusted database-owner path đọc Workspace/member/invitation projection/audit/event content nhưng không đọc inbox/read state/preferences của người khác và không thể mutation chỉ từ quyền đọc.

Module 5 chỉ được gọi là PASS sau khi migration, pgTAP, lint, typecheck, Node tests, build và walkthrough bảo mật trên Supabase Local đều thành công.
