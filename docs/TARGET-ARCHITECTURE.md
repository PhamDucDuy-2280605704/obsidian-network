# Kiến trúc mục tiêu — OBSIDIAN NETWORK

Tài liệu này hợp nhất kiến trúc mục tiêu với các quyết định nghiệp vụ đã được duyệt và cần được đọc cùng trạng thái triển khai có ngày trong `docs/QA-REPORT.md`. Source hiện có Module 1–4 và implementation source Module 5 In-app Notifications. Module 5 chưa được xác nhận apply migration/QA trên Supabase Local trong handoff này. Module 6 Admin UI và trusted Platform Admin bootstrap vẫn thuộc phần việc tiếp theo; Workspace chỉ dùng role Owner/Member/Viewer và tách riêng Platform Admin.

## Stack và hiện trạng source

- Next.js `16.4.6`, React `19.3.0`, TypeScript, Tailwind CSS `4.3.5` (theo `package.json`).
- Supabase CLI `3.2.0` được khai báo trong `devDependencies`.
- `eslint` `10.15.0`, `eslint-config-next` `16.4.6`. Cây peer dependency của các plugin ESLint còn cần xác minh; lint pass không tự chứng minh dependency tree hợp lệ.
- Chưa thêm thư viện Auth/database ngoài các dependency được khai báo.
- Source có hai migration Auth cho `profiles` và `account_deletion_requests`, với RLS tương ứng. Schema Workspace được triển khai qua migration 4A core và 4B invitations; UI/server actions dùng user-scoped SSR client, service-role chỉ ghi delivery bookkeeping. Module 5 bổ sung notification events/inbox/preferences và quyền đọc Workspace của Platform Admin. Admin UI và trusted bootstrap workflow vẫn thuộc Module 6.

## Sáu module chính thức

1. Public Home và Design System.
2. Tài khoản và Xác thực.
3. Dashboard.
4. Workspace Management.
5. In-app Notifications.
6. Admin.

Không bổ sung Chat/DM, Task/Kanban, Calendar/Gantt, Goals, Documents/File Management, AI Assistant/API, Google Calendar, GitHub OAuth, Webhooks, PWA, service worker, offline/install app, browser push hoặc native mobile.

## Cấu trúc mục tiêu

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

Chỉ tạo thư mục, dependency, route và API khi module được triển khai; không dựng placeholder giả có hành vi không hoạt động.

## Luồng tin cậy

Browser → Next.js Server → xác thực session → kiểm tra quyền ở server → Supabase user-scoped client → PostgreSQL RLS. Browser/client không phải nguồn sự thật cho user ID, role, membership hoặc quyền. API chỉ trả DTO tối thiểu cần cho màn hình.

- Server Components là mặc định; Client Components chỉ dùng cho tương tác thực sự cần thiết.
- Service-role key chỉ ở server-only code; tuyệt đối không đưa vào `NEXT_PUBLIC_*` hoặc bundle client.
- RLS bật cho mọi bảng trong schema exposed; grant và RLS phải được rà soát riêng.
- Không cache dữ liệu riêng tư giữa user hoặc workspace.
- Không bật realtime subscription nếu chưa có use case trong sáu module được duyệt.

<!-- OBSIDIAN OWNER MEMBERSHIP ARCHITECTURE START -->
### Phạm vi authorization cho membership mutation

- Mọi thao tác mời/gỡ thành viên phải gắn với một `workspace_id` cụ thể; server lấy actor từ session và xác minh actor là Owner của chính Workspace đó.
- DELETE chỉ tác động hàng `workspace_members` có đúng cả `workspace_id` và `user_id` mục tiêu. RLS phải lặp lại điều kiện cùng Workspace; không dựa vào nút ẩn/hiện ở UI.
- Gỡ membership không được xóa user toàn nền tảng, profile hoặc membership ở Workspace khác. Owner của A không được dùng quyền tại A để thao tác trên B.
- Không cho gỡ Owner cuối hoặc chuyển Owner qua nhiều bước không atomic. Invitation chỉ tạo membership sau khi accept hợp lệ.
<!-- OBSIDIAN OWNER MEMBERSHIP ARCHITECTURE END -->

## Quyết định nghiệp vụ đã duyệt

Đặc tả chi tiết có hiệu lực cho Module 4 là [`MODULE-4-WORKSPACE-SPEC.md`](./MODULE-4-WORKSPACE-SPEC.md). Khi có khác biệt giữa các bảng quyền/luồng cũ và đặc tả Module 4, dùng quyết định đã chuẩn hóa trong tài liệu này.

| Chủ đề | Quyết định | Hệ quả thiết kế |
|---|---|---|
| Owner mỗi Workspace | Chỉ một Owner | Mọi Workspace có đúng một Owner đang hoạt động; chuyển Owner phải atomic; không được xóa/hạ role Owner cuối cùng. |
| Vòng đời Workspace | Archive, giữ dữ liệu | Archive không phải physical delete; không tự động purge dữ liệu trong release hiện tại; chặn hoạt động ghi/invitation thông thường khi đã archive; có luồng restore được bảo vệ. |
| Invitation | 7 ngày | `expires_at` mặc định bằng thời điểm tạo cộng 7 ngày; accept kiểm tra hết hạn, revoke, email đã xác minh và replay. |
| Xóa tài khoản | Gửi yêu cầu để review/fulfil | Submit request không xóa tài khoản ngay; Platform Admin xử lý theo quy trình có audit và kiểm tra dữ liệu liên quan trước khi fulfil. |

## Quy tắc account deletion

Yêu cầu xóa tài khoản không được coi là lệnh xóa ngay. Trước khi fulfil cần kiểm tra Workspace mà người dùng sở hữu, chuyển Owner nếu cần, invitation đang hoạt động, nghĩa vụ lưu audit/security records và chính sách retention/backup. Không để user cuối cùng của Workspace mất quyền sở hữu hoặc xoá Platform Admin cuối cùng do quy trình xóa tài khoản. Thời hạn xử lý, quy tắc anonymize/delete dữ liệu và xử lý backup vẫn là policy gate, chưa được giả định.

## Bảo vệ vận hành

- Không tạo public self-escalation cho Platform Admin; bootstrap phải là trusted one-time server-side flow.
- Platform Admin và Workspace roles là hai miền quyền độc lập.
- Platform Admin mặc định đọc được nội dung riêng tư của mọi Workspace, không phụ thuộc membership; quyền này không trao write/update/delete hoặc hành động thay người dùng.
- Mọi thao tác nhạy cảm ghi audit từ trusted server path; không ghi password, token, cookie hay secret.
