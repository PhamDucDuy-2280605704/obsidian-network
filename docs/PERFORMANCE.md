# Performance — OBSIDIAN NETWORK

## Mục tiêu đo lường

Đây là mục tiêu tham chiếu, không phải số liệu đạt được:

- LCP ≤ 2.5s
- INP ≤ 200ms
- CLS ≤ 0.1

## Nguyên tắc thiết kế

- Server Components mặc định; client state chỉ cho tương tác cần thiết.
- Lazy-load phần Admin hoặc component nặng khi có bằng chứng cần thiết.
- Ổn định kích thước ảnh/media/skeleton để giảm CLS.
- Không tải font, ảnh, analytics hoặc thư viện ngoài nếu không cần.
- Hạn chế client state và fetch lặp.
- Query đúng cột, paginate dữ liệu lớn, tránh N+1.
- Không cache response riêng tư giữa users hoặc Workspaces.
- Thêm index theo query/filter/order/workload thực tế, không theo cảm tính.

## Baseline và quyết định đã dùng

- Public Home dùng Server Component, ít client-side state và không thêm thư viện giao diện chỉ để trang trí.
- Navigation dùng Next Link; anchor nội bộ giữ đơn giản.
- Reduced-motion preference được tôn trọng.
- Private data không được đưa vào cache dùng chung.
- Các Workspace lists, users, invitations, notifications và logs cần giới hạn trang khi dữ liệu tăng.

## Quy trình đo trước khi báo cáo

Đo public home, Auth, Dashboard, Workspace, Notifications và Admin trên desktop/mobile; lưu browser/OS, viewport, thiết bị, network profile, sample size, LCP/INP/CLS, bundle size và request/query count.

Không ghi `PERFORMANCE PASS` nếu chỉ có build/smoke hoặc không có số đo browser. Nếu chưa có profiler/field metrics, ghi `NOT MEASURED`.
