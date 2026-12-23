# Lessons Learned

## Khởi tạo dự án

- Giữ `strict: true` trong TypeScript; không tắt kiểm tra để né lỗi.
- Không tự nâng cấp dependency chỉ vì có warning; cần xác định tương thích và cập nhật lockfile đồng bộ.
- Không dùng kết quả lint/typecheck/build từ source cũ để xác nhận source mới.

## UI và React

- Ưu tiên Server Components; chỉ tạo Client Component khi có tương tác cần state phía client.
- Tránh ref mutation, side effects và cập nhật state không đúng chỗ trong render/effect.
- Không dùng mock stats/testimonials để làm trang marketing có vẻ đầy dữ liệu.
- Không tạo button giả hoặc form không xử lý nghiệp vụ.
- Kiểm tra tiếng Việt, email dài, tên dài, viewport hẹp và khả năng bàn phím.

## Cơ sở dữ liệu và bảo mật — cần áp dụng ở các module sau

- Migration và generated types phải khớp.
- Helper function phải có trước policy/trigger phụ thuộc.
- RLS phải hẹp; kiểm tra ít nhất hai workspace độc lập.
- Không để service role key ở client.
- Không tin role do client gửi.
- Bootstrap Admin không được yêu cầu Auth user tồn tại khi chạy migration.

## Next.js 16 + Tailwind CSS 4

- Không cấu hình `@tailwindcss/turbopack` như custom CSS loader của Next.js 16.
- Dùng `@tailwindcss/postcss` trong `postcss.config.mjs`; giữ `@import "tailwindcss"` trong global CSS.
- Turbopack của Next.js 16 xử lý CSS thông dụng tích hợp sẵn; không thêm loader khi không có yêu cầu đặc biệt.
- Luôn smoke-test `npm run dev` và mở route thật trên browser; production build PASS không thay thế runtime verification.

## Next.js 16 Cache Components — lỗi blocking-route ở `/notifications/preferences`

- **Mô tả:** dev báo `Route "/notifications/preferences": Next.js encountered uncached data during prerendering or a navigation` tại `await connection()` trong `NotificationPreferencesPage`. `npm run build` vẫn PASS nên lỗi chỉ lộ khi chạy dev và mở route thật.
- **Root cause:** `cacheComponents: true` kiểm tra điều hướng tức thì. `/notifications/loading.tsx` chỉ là ranh giới Suspense của segment `notifications`; điều hướng giữa `/notifications` và `/notifications/preferences` dùng chung ranh giới đã mount nên trang con vẫn bị coi là blocking.
- **Ảnh hưởng:** cảnh báo/lỗi trong dev và điều hướng sang trang tùy chỉnh không được coi là tức thì.
- **Cách sửa:** thêm `src/app/notifications/preferences/loading.tsx` làm ranh giới Suspense riêng. Không đổi logic dữ liệu, auth hay RLS.
- **Phòng tránh:** trang con dùng `connection()`/`searchParams` cần `loading.tsx` riêng khi có thể điều hướng từ trang anh em cùng segment cha. Luôn quét route thật bằng `next dev` sau khi build PASS.
- **Regression test:** `tests/notifications-preferences-loading.test.mjs` (kiểm tra sự tồn tại của loading boundary) và quét runtime bằng `next dev` trên toàn bộ route.
