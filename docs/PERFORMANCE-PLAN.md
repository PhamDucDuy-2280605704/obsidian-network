# Performance Plan

## Mục tiêu đo lường

-   LCP \<= 2.5s
-   INP \<= 200ms
-   CLS \<= 0.1

Đây là target, không phải kết quả đo hiện tại.

## Frontend

-   Server Components mặc định.
-   Lazy-load khu vực Admin và component nặng.
-   Ổn định kích thước media/skeleton để giảm CLS.
-   Không tải thư viện, font, ảnh ngoài nếu không cần.
-   Hạn chế client state và fetch lặp.

## Data

-   Select đúng cột; paginate notifications, members, invitations,
    users, logs.
-   Tránh N+1; batch query độc lập.
-   Không cache response riêng tư giữa identity.
-   Chỉ thêm index dựa trên query/filter/order thực tế.

## Đo

Đo public home, auth, dashboard, workspace, notifications, admin trên
desktop/mobile; ghi thiết bị, browser, network, sample size,
LCP/INP/CLS, bundle size, request/query count. Không công bố performance
PASS khi chưa có số đo.
