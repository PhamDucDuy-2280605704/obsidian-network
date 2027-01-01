# Design System — OBSIDIAN NETWORK

## 1. Định hướng

OBSIDIAN NETWORK dùng nền than chì, bề mặt tối, chữ sáng và màu nhấn tím lavender. Tông cyan và hồng tím chỉ dùng cho trạng thái hoặc phân loại có ý nghĩa; không dùng nhiều màu nhấn cạnh tranh trong cùng một màn hình. Các section sáng của Public Home vẫn giữ nền off-white để tạo nhịp thị giác.

Không dùng ảnh stock, ảnh nền hoặc số liệu marketing trong UI. Mockup/illustration phải được dựng bằng CSS/SVG và được hiểu là minh họa.

## 2. Color tokens

| Token | Giá trị | Vai trò |
|---|---|---|
| `--background` | `#0b0d10` | Nền ứng dụng |
| `--surface` | `#111419` | Bề mặt cơ bản |
| `--surface-raised` | `#171b21` | Bề mặt nổi |
| `--surface-light` | `#f2f1ed` | Section sáng Public Home |
| `--foreground` | `#f1f0ed` | Chữ trên nền tối |
| `--muted` | `#a2a8b1` | Chữ phụ |
| `--accent` | `#b58cff` | Lavender — hành động/chọn hiện tại |
| `--accent-deep` | `#8b5cf6` | Accent đậm/gradient |
| `--cyan-accent` | `#67e8f9` | Trạng thái/nhấn phụ |
| `--pink-accent` | `#f0abfc` | Trạng thái/nhấn phụ |
| `--line` | `rgba(181,140,255,.16)` | Viền vùng tối |

Không khai báo một màu brand riêng trong CSS Module nếu đã có token tương ứng. Màu semantic như success, warning và destructive phải được giữ phân biệt với màu brand.

## 3. Typography

Font stack dùng local fonts: `Segoe UI Variable`, `Segoe UI`, `Arial`, sans-serif. Không tải font bên thứ ba trong runtime.

| Cấp chữ | Token | Kích thước | Cách dùng |
|---|---|---:|---|
| Display | `--on-size-display` | 42–64px; mobile 38–48px | Hero H1 |
| Section | `--on-size-section-title` | 32–48px; mobile 30–36px | H1 trang, H2 section |
| Panel | `--on-size-panel-title` | 22px | Tiêu đề panel |
| Card | `--on-size-card-title` | 18px | Tiêu đề card/H3 |
| Body | `--on-size-body` | 16px | Nội dung chính |
| Supporting | `--on-size-support` | 15px | Điều hướng, nút, label, mô tả phụ |
| Caption | `--on-size-caption` | 13px | Metadata, eyebrow, badge |

Weights: 400, 500, 600, 700. Line-height: heading 1.2, supporting 1.5, body 1.7. Không dùng selector toàn cục kiểu `body [class] p` hoặc `body *` để ép mọi nội dung vào cùng một cỡ chữ. CSS Module được quyền điều chỉnh theo vai trò component bằng token dùng chung.

## 4. Layout và breakpoints

- Container public tối đa 1180px; nội dung Admin tối đa 1500px.
- `minmax(0, 1fr)` và `min-width: 0` phải được dùng cho các cột có nội dung dài.
- Bảng dữ liệu được phép scroll ngang bên trong wrapper, không kéo rộng toàn bộ document.
- Workspace detail: 3 cột ở desktop rộng, 2 cột khi right rail chuyển xuống dưới, 1 cột ở tablet; navigation mobile dùng lưới 2 cột và chuyển 1 cột ở màn hình rất hẹp.
- Admin: sidebar có nhãn ở tablet; mobile chuyển thành navigation cuộn ngang có cả biểu tượng và nhãn.
- User topbar: ẩn email dài ở viewport hẹp, nhưng giữ tên truy cập cho menu tài khoản.

Các breakpoint đang được dùng trong các module gồm 1450, 1020, 980, 860, 800, 720, 600, 580, 480, 380 và 360px. Đây là các điểm chuyển đổi theo layout cụ thể, không phải tất cả đều là breakpoint bắt buộc cho mọi component.

## 5. Interaction và accessibility

- Focus-visible phải có outline rõ và không chỉ dựa vào đổi màu.
- Mọi điều khiển phải có accessible name; icon-only control cần aria-label/title phù hợp.
- Disabled control phải thể hiện trạng thái và không giả vờ hoạt động.
- Form phải có label, feedback và validation phù hợp.
- Semantic landmarks: header, nav, main, section, article, footer.
- Menu disclosure native dùng `details/summary` khi phù hợp.
- Hỗ trợ keyboard navigation, `lang="vi"`, nội dung tiếng Việt không cắt dấu và chuỗi email/tên dài được phép xuống dòng.
- Tôn trọng `prefers-reduced-motion`.

## 6. Shared foundation

`src/app/typography.css` định nghĩa type tokens và semantic defaults. `src/app/ui-foundation.css` định nghĩa focus, form interaction và overflow-safe base rules. `src/app/globals.css` giữ các style Public Home và các vùng dùng chung; CSS Module của từng module quản lý layout/component chi tiết.

Các module tái sử dụng cùng token và quy tắc tương tác: Public Home, Auth/Account, Dashboard, Workspace, In-app Notifications và Platform Admin. Không dùng giao diện hoặc trạng thái phía client thay thế kiểm tra quyền phía server.

## 7. Quality gates

Kiểm tra tối thiểu ở viewport 320, 360, 390, 600, 720, 768, 860, 980, 1024, 1280 và 1440px với các trang phù hợp. Với layout đã đăng nhập, cần test riêng bằng tài khoản Owner/Member/Viewer/Admin. Build, source tests hoặc guest smoke không thay thế authenticated browser acceptance. LCP, INP và CLS chỉ được báo cáo sau khi đo thực tế trên browser/field metrics.
## 8. UI/UX consistency pass — Batch 01 (29/12/2026)

Batch UI/UX dùng chung token từ `src/app/ui-foundation.css`; không tạo Design System thứ hai và không thêm dependency.

| Token | Giá trị tham chiếu | Vai trò |
|---|---:|---|
| `--on-radius-xs` | 6px | Badge/menu item nhỏ |
| `--on-radius-control` | 9px | Button, input, select, navigation |
| `--on-radius-card` | 13px | Card, list item, table wrapper |
| `--on-radius-panel` | 17px | Panel, auth shell, popover |
| `--on-radius-pill` | 999px | Chip, status, filter |
| `--on-control-height` | 44px | Mục tiêu chiều cao điều khiển tương tác |

Quy tắc áp dụng:

- Public Home và Account/Auth dùng cùng button, input, feedback và panel geometry.
- User Portal giữ topbar chung; Admin Portal giữ sidebar riêng, nhưng chia sẻ cùng radius, focus ring và motion rules.
- Dashboard chỉ trình bày các số liệu suy ra từ dữ liệu Workspace và unread count đã được cung cấp cho component; không thêm query hoặc dữ liệu giả.
- Workspace, Notifications và Platform Admin giữ nguyên route, nghiệp vụ, server actions và quyền; thay đổi ở batch này chỉ thuộc presentation layer.
- Mọi hover effect chỉ áp dụng cho thiết bị có hover chính xác; touch target hướng tới tối thiểu 40–44px.
- `prefers-reduced-motion` luôn được tôn trọng; không dùng animation để truyền tải trạng thái duy nhất.
- Các breakpoint tiếp tục theo layout module hiện hành; kiểm tra màn hình hẹp và nội dung tiếng Việt/email dài.

**Giới hạn nghiệm thu:** CSS/source regression assertions không thay thế browser acceptance. Authenticated Workspace/Admin browser checks cần test accounts riêng; LCP/INP/CLS vẫn phải được đo thực tế trước khi đánh dấu Performance PASS.

## 9. Icon registry dùng chung

`src/components/ui/icon.tsx` là nguồn biểu tượng duy nhất cho điều hướng và các biểu tượng chức năng dùng chung. Không thêm dependency icon chỉ để tạo glyph cho menu.

- Dùng cùng nét SVG, `currentColor`, kích thước theo ngữ cảnh và `aria-hidden="true"` cho icon trang trí.
- Nhãn chữ luôn đi cùng icon trong menu chính; không dùng icon-only navigation trên desktop/tablet/mobile.
- Icon-only shortcut phải có accessible name cụ thể qua `aria-label`.
- `FeatureIcon` ánh xạ về registry chung thay vì tự định nghĩa path trùng lặp.
- Dấu trạng thái (đang chọn, chưa đọc, lỗi) không được biểu đạt chỉ bằng màu.
