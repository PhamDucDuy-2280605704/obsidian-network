# UI Consolidation — OBSIDIAN NETWORK

## Phạm vi

Bản vá này đồng bộ nền tảng UI cho sáu module: Public Home/Design System, Account/Auth, Dashboard, Workspace Management, In-app Notifications và Platform Admin.

## Thay đổi chính

- Gom typography tokens và semantic defaults vào `src/app/typography.css`.
- Thêm `src/app/ui-foundation.css` cho focus-visible, disabled state, form accent và overflow-safe wrappers.
- Loại bỏ các bộ quy tắc typography toàn cục cũ được đánh dấu `OBSIDIAN NETWORK TYPOGRAPHY CLARITY`; giữ lại các style mockup Public Home có phạm vi riêng trong `globals.css`.
- Đồng bộ điểm nhấn Public Home sang lavender để khớp token hiện hành.
- Dọn CSS workaround typography ở User Portal và Dashboard.
- Gom các bản vá responsive Workspace vào một khối dễ bảo trì.
- Giữ nhãn điều hướng Admin ở tablet; mobile có icon và nhãn trong thanh cuộn ngang.
- Sửa empty state Notifications để không báo inbox trống khi vẫn có system notification.
- Rút gọn UUID người nhận trong bảng Admin; không thực hiện thêm truy vấn service-role cho từng hàng.
- Cập nhật các source tests đang kiểm tra CSS marker cũ và thêm UI foundation test suite.

## Không thay đổi

Không thay đổi schema, migration, RLS, RPC, Server Actions, Auth flows, role checks, business permissions, dữ liệu, environment variables, SMTP, Supabase Hosted, Vercel settings hoặc deployment.

## Validation

Installer gọi `scripts/RUN-VALIDATION.ps1` sau khi áp dụng. Bộ này chạy Node tests, TypeScript, ESLint, dependency audit, production build và local production smoke theo cấu hình repository.

- Chỉ ghi `PASS` nếu runner trên máy đích hoàn tất thành công.
- Các bài test PostgreSQL/Supabase Local có thể `SKIP` nếu không có isolated target; `SKIP` không phải `PASS`.
- Workspace/Admin authenticated browser E2E, destructive flows, LCP/INP/CLS không được tuyên bố PASS nếu chưa có đúng test accounts/target và phép đo.
- Nếu validation local thất bại, installer tự khôi phục các file source đã sao lưu và giữ log để kiểm tra.

## Baseline

`master` commit: `f9ef821fac6acc96715e08f32c8c4a3a5010511a`.
