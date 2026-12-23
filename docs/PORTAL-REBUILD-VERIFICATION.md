# Kiểm tra bản tách User Portal / Admin Portal

## Đã kiểm tra trong môi trường đóng gói

- `node --test`: 89 test, 87 pass, 0 fail, 2 skip có chủ đích.
  - Test return-path tùy chọn được skip theo điều kiện test.
  - Test quyền Platform Admin cần `OBSIDIAN_PG_TEST_URL` để chạy trên PostgreSQL thật; biến này không được cấu hình.
- TypeScript `transpileModule` parse 95 file `.ts` / `.tsx`: 0 lỗi cú pháp.
- Kiểm tra tĩnh các đường dẫn nội bộ, route portal, cookie session, reset guard và các yêu cầu phân tách User/Admin nằm trong bộ test.
- Script reset không có cờ `--confirm` đã được thử và dừng với mã thoát 2 trước khi chạy Supabase CLI.
- Đã rà soát gói xuất: không chứa `.env.local`, `.env`, `node_modules`, `.next`, `.git` hoặc `supabase/.temp`.

## Chưa thể xác minh ở môi trường này

- `npm run typecheck`, `npm run lint`, `npm run build` và `npm run test:smoke` chưa được chạy thành công vì dependencies chưa được cài hoàn chỉnh trong môi trường đóng gói.
- Migration mới `20261223120000_separate_admin_portal.sql` và `supabase/seed.sql` chưa được apply vào PostgreSQL/Supabase thật hoặc local.
- Chưa kiểm thử end-to-end hai cookie trong trình duyệt thực, thao tác Auth Admin, broadcast notification, reset mật khẩu, archive/restore và RLS trên database đang chạy.
- Chưa triển khai production.

## Cách xác minh sau khi tải source

1. Sao chép `.env.example` thành `.env.local`, điền URL, publishable key và service-role/secret key của **Supabase Local**.
2. Chạy `npm ci`.
3. Chạy `npx supabase start`.
4. Chạy `npm run db:reset:local` để xóa và tạo lại **database local**, áp dụng migrations và seed.
5. Chạy `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:smoke`.
6. Kiểm thử hai cổng trong trình duyệt bằng tài khoản riêng:
   - Admin: `admin@obsidian.net` / `Admin@123456`
   - User: `pduy14102004@gmail.com` / `User@123456`

Các mật khẩu trên chỉ dành cho Supabase Local. Không sử dụng trên môi trường chia sẻ/production. Không chạy reset trên Supabase Hosted. Muốn reset dữ liệu remote cần backup, xác nhận project đích và một quy trình bảo trì riêng.
