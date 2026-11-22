# Kiến trúc hiện tại và định hướng

## Hiện trạng Module 1

- Next.js App Router, React Server Components mặc định.
- TypeScript strict mode.
- Tailwind CSS 4 cùng CSS custom properties cho design tokens.
- Không có dependency mới cho UI.
- Không có client component, API route, database hoặc environment variable cần thiết ở giai đoạn này.
- Các liên kết điều hướng công khai dùng `next/link`; liên kết tới section dùng anchor.
- Không tải font hoặc ảnh từ dịch vụ bên ngoài.

## Route map hiện có

| Route | Mục đích | Trạng thái |
|---|---|---|
| `/` | Public Home | Giao diện đã tạo |
| `/login` | Trạng thái đăng nhập | Thông báo; chưa có auth |
| `/register` | Trạng thái đăng ký | Thông báo; chưa có auth |
| `/privacy-policy` | Dự thảo quyền riêng tư | Nội dung dự thảo |
| `/terms-of-use` | Dự thảo điều khoản | Nội dung dự thảo |
| `not-found` | Trang 404 | Đã tạo |
| `error.tsx` | Error boundary cho lỗi runtime ở route | Đã tạo; nút thử lại gọi `reset()` |
| `/robots.txt` | Hướng dẫn crawler | Tạo từ `robots.ts` |

## Định hướng kiến trúc các module sau

```text
src/
  app/
  components/
  features/
  lib/
    auth/
    security/
    supabase/
    validation/
  types/
supabase/
  migrations/
  seed.sql
tests/
docs/
```

Các thư mục này sẽ được thêm khi module cần dùng, không tạo sẵn dependency hoặc API cho tính năng ngoài phạm vi.

## Ranh giới và quyết định nghiệp vụ

- Server-side authorization là nguồn quyết định quyền; RLS bảo vệ dữ liệu ở database.
- Không dùng role gửi từ client để cấp quyền.
- Không đưa service role key ra client.
- Supabase Local được ưu tiên cho phát triển; không thử nghiệm trên Production.
- Mỗi Workspace có một Owner; transfer phải atomic.
- Workspace archive giữ dữ liệu, không tự động physical-delete trong release hiện tại.
- Invitation mặc định hết hạn sau 7 ngày.
- Account deletion được xử lý theo request và quy trình review/fulfil; submit không xóa ngay.
- Phải hoàn thiện Auth/RBAC và migration/RLS trước các trang nghiệp vụ phụ thuộc.

Chi tiết schema, flow, role và security nằm trong `TARGET-ARCHITECTURE.md`, `ERD.md`, `BUSINESS-FLOWS.md`, `RBAC-MATRIX.md` và `THREAT-MODEL.md`.

<!-- OBSIDIAN MODULE 2 ARCHITECTURE START -->

## Module 2 — Authentication đã được triển khai trong source

- `src/lib/supabase/client.ts`: browser client qua `@supabase/ssr`.
- `src/lib/supabase/server.ts`: server client dùng async `cookies()`.
- `src/proxy.ts`: refresh phiên theo request bằng `auth.getClaims()`; không dùng `getSession()` làm ranh giới bảo mật.
- `src/app/auth/callback/route.ts`: đổi PKCE code và chỉ redirect tới route nội bộ được allowlist.
- `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`: các luồng Supabase Auth thực.
- `/account/profile`, `/account/deletion-request`: Server Components kiểm tra `auth.getUser()` trước khi đọc dữ liệu cá nhân.
- Mọi thay đổi profile/request đi qua RLS; không dùng `service_role` trong ứng dụng.

Migration Auth được tạo trong `supabase/migrations/` nhưng không tự apply. Chỉ đánh dấu Module 2 hoàn tất sau khi áp dụng và test trên Supabase Local.
<!-- OBSIDIAN MODULE 2 ARCHITECTURE END -->
