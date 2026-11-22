# Performance Report — Module 1

## Các quyết định giảm tải

- Trang chủ là Server Component; không thêm client-side state hoặc thư viện giao diện.
- Không tải ảnh ngoài, video, font web hoặc analytics.
- Dùng CSS/SVG nội bộ cho nhận diện và minh họa.
- CSS được gom trong một stylesheet toàn cục; không thêm animation chạy liên tục.
- Navigation tới trang dùng Next Link; anchor tới section giữ thao tác đơn giản.
- Có `prefers-reduced-motion` để giảm chuyển động.

## Đo lường

LCP, INP, CLS, bundle size và request count: **NOT RUN** trong môi trường hiện tại vì không có browser profiler/Lighthouse gắn với máy người dùng và không có production build đã xác minh.

Mục tiêu dự án theo Master Prompt: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 khi có môi trường đo phù hợp. Đây là mục tiêu, không phải kết quả đo hoặc cam kết cho mọi điều kiện mạng.

## Việc cần đo sau khi áp dụng

1. Chạy production build và smoke test.
2. Kiểm tra lần tải đầu của `/` trên desktop và mobile.
3. Đo LCP/CLS, kiểm tra focus và menu tương tác.
4. Ghi bundle size và số request trong browser devtools.
5. Lặp lại sau khi tích hợp Supabase và các module riêng tư.
