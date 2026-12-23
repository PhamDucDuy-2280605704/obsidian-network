# Design System — OBSIDIAN NETWORK

## Định hướng

Giao diện theo tinh thần obsidian: nền tối, bề mặt than chì, đường viền tiết chế, điểm nhấn màu đồng nhạt. Không dùng ảnh nền, ảnh stock hoặc số liệu marketing. Các hình khối trang trí và mockup đều được dựng bằng CSS/SVG; mockup được ghi rõ là minh họa.

## Design tokens

| Token | Giá trị | Vai trò |
|---|---|---|
| `--background` | `#0b0d10` | Nền chính |
| `--surface` | `#111419` | Bề mặt tối |
| `--surface-raised` | `#171b21` | Bề mặt nhấn |
| `--surface-light` | `#f2f1ed` | Section sáng |
| `--foreground` | `#f1f0ed` | Chữ trên nền tối |
| `--ink` | `#17191d` | Chữ trên nền sáng |
| `--muted` | `#a2a8b1` | Chữ phụ trên nền tối |
| `--accent` | `#d4b58b` | Đồng nhạt / CTA |
| `--line` | `rgba(255,255,255,.12)` | Viền nền tối |
| `--line-dark` | `rgba(18,22,27,.12)` | Viền nền sáng |

## Typography

OBSIDIAN NETWORK dùng **một thang chữ thống nhất** cho toàn bộ trang và các module tiếp theo. Không tự đặt cỡ chữ riêng lẻ khi đã có token tương ứng.

| Cấp chữ | Kích thước | Độ đậm | Cách dùng |
|---|---:|---:|---|
| Hero display | 38–60px; mobile 38–48px | 700 | Tiêu đề lớn ở hero công khai |
| Page H1 / Section | 30–44px; mobile tối thiểu 30px | 700 | Tiêu đề chính của trang và section |
| Panel / H2 | 20px | 700 | Tiêu đề panel, nhóm nội dung |
| Card / H3 | 18px | 700 | Tiêu đề thẻ và nhóm nội dung |
| Body | 16px | 400 | Nội dung chính và mô tả |
| Supporting / controls | 14px | 500–600 | Nội dung phụ, điều hướng, nút, mô tả ngắn |
| Caption / metadata | 12px | 600 | Eyebrow, số thứ tự, nhãn role và metadata |

- Font stack: `Segoe UI Variable`, `Segoe UI`, `Arial`, sans-serif; không tải font bên thứ ba trong runtime.
- Chỉ dùng weight 400, 500, 600 và 700; không dùng các giá trị tùy biến như 550, 650, 750.
- Line-height: heading 1.2, supporting 1.5, body 1.7.
- Cùng một cấp luôn dùng cùng kích thước/độ đậm. Không thu nhỏ chữ tùy tiện ở mobile; chỉ co tiêu đề theo token responsive.
- Letter spacing mặc định `normal`; chỉ dùng tracking cho wordmark, eyebrow và metadata nơi cần phân cấp.
- Heading, đoạn văn và hành động dùng kiểu viết tự nhiên (sentence case). Eyebrow, breadcrumb kỹ thuật, metadata và role badge dùng chữ IN HOA nhất quán. Không tự viết hoa toàn bộ nội dung mô tả.
- Màu chữ phải đủ tương phản với nền; nội dung tiếng Việt giữ `lang="vi"` và đủ line-height để không cắt dấu.
- Các dòng nhấn trong cùng một heading kế thừa cùng font, cỡ và weight; chỉ thay màu, không đổi sang font trang trí hoặc tracking khác.

## Layout và component

- Container tối đa 1180px, padding thích ứng theo viewport.
- Header sticky, nền mờ và viền dưới nhẹ.
- Navigation desktop chuyển sang disclosure menu native ở mobile.
- Button có trạng thái hover/focus và liên kết tới route thật.
- Feature cards, workflow cards và principles list được dùng có tiết chế.
- Các trang dùng chung BrandMark, SiteHeader, SiteFooter và InfoPage.
- Không có bảng dữ liệu giả hoặc form chỉ mang tính trang trí.

## Responsive breakpoints

- Desktop: trên 1050px.
- Tablet: 861–1050px, navigation co gọn.
- Mobile/tablet nhỏ: tối đa 860px, menu disclosure.
- Mobile: tối đa 600px, section/card chuyển thành một cột.

Các breakpoint được định nghĩa trong `src/app/globals.css`.

## Accessibility

- Semantic landmarks: header, nav, main, section, article, footer.
- Link có tên truy cập; logo có accessible label.
- Menu mobile dùng `<details>`/`<summary>` native.
- Focus-visible có viền rõ.
- Có `prefers-reduced-motion`.
- Trang lỗi và trang trạng thái có nội dung mô tả, không chỉ dựa vào màu sắc.

## Quy ước cho module tiếp theo

Auth, Dashboard, Workspace, Notifications và Admin phải tái sử dụng tokens, button, field, badge, table, dialog và navigation primitives. Các màn hình cần tách theo nhiệm vụ; mỗi trang có loading, empty, error và unauthorized state phù hợp. Không đưa logic phân quyền vào trạng thái giao diện thay cho xác thực phía server.
