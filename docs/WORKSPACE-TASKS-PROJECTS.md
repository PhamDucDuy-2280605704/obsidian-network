# Workspace Projects & Tasks — OBSIDIAN NETWORK

## Mục tiêu và phạm vi

Module Projects & Tasks mở rộng bên trong từng Workspace hiện hữu. Một Workspace có nhiều Project; mỗi Project có nhiều Task. Không tạo Workspace roles mới và không thay đổi User Portal/Admin Portal.

### Chức năng

- Danh sách Project theo Workspace, tổng số task, số task hoàn thành và phần trăm tiến độ.
- Tạo/cập nhật Project, mô tả, hạn dự kiến, trạng thái `active`, `completed`, `archived`.
- Bảng Kanban bốn cột: `todo`, `in_progress`, `blocked`, `done`.
- Task có tiêu đề, mô tả, mức ưu tiên `low`, `normal`, `high`, `urgent`, người phụ trách và hạn hoàn thành.
- Chuyển trạng thái Task, đánh dấu hoàn thành theo timestamp tự động, lưu trữ mềm và khôi phục Task. Khi chuyển Task sang `done`, `completed_at` được ghi; khi mở lại, trường này được xóa.
- Lưu trữ và mở lại Project; dữ liệu Task không bị xóa vật lý.
- Bộ lọc hiển thị công việc lưu trữ theo Project.

## Phân quyền

| Workspace role | Đọc Project/Task | Tạo/cập nhật Project | Tạo/cập nhật Task | Lưu trữ/mở lại Project |
|---|---|---|---|---|
| Owner | Có | Có | Có | Có |
| Member | Có | Có | Có | Không |
| Viewer | Có | Không | Không | Không |

Chỉ Owner và Member đang thuộc đúng Workspace có thể được gán Task. Chuyển thành viên thành Viewer tự gỡ các assignee của người đó trên cả Task đang mở và Task đã lưu trữ; gỡ thành viên khỏi Workspace cũng tự gỡ assignee nhờ FK `ON DELETE SET NULL` chỉ trên cột assignee.

Mọi RPC kiểm tra `auth.uid()`, membership và trạng thái Workspace/Project ở PostgreSQL. Server Actions kiểm tra User session và `expected_user_id`, sau đó chỉ gọi RPC có tên cố định. Không dùng service-role key cho luồng người dùng. RLS cho phép `authenticated` đọc Project/Task theo membership; direct INSERT/UPDATE/DELETE bị thu hồi và mọi ghi dữ liệu đi qua RPC.

## Ranh giới tenant và lưu trữ

- Mọi Project thuộc đúng một `workspace_id`.
- Task lưu cả `workspace_id` và `project_id`; composite foreign key buộc Project tham chiếu phải thuộc cùng Workspace.
- Assignment có composite FK tới membership cùng Workspace.
- Workspace archived hoặc Project archived/completed sẽ khóa cập nhật Task; Project completed có thể được Owner/Member đưa về active, Project archived chỉ Owner mở lại.
- Task archive là soft archive; task có thể được khôi phục khi Workspace và Project vẫn active.
- Không có thao tác physical DELETE cho Project hoặc Task.

## Route

- `/workspaces/[workspaceId]/projects` — danh sách Project.
- `/workspaces/[workspaceId]/projects/[projectId]` — chi tiết Project và Kanban board.
- Workspace navigation hiển thị mục **Projects & Tasks** tại `/workspaces/[workspaceId]/projects`; các mục hiện hữu như `workspace-members` và `workspace-invitations` vẫn được giữ nguyên.

## Migration và kiểm thử

Migration additive: `supabase/migrations/20261230100000_workspace_projects_tasks.sql`. Không sửa migration cũ và không tự chạy migration trên Supabase Hosted.

Kiểm thử:

- `kiem-thu/workspace-projects-tasks.test.mjs` — kiểm tra cấu trúc migration, RLS/RPC, Server Actions, route, read-only Viewer và pgTAP coverage.
- `supabase/tests/workspace_projects_tasks.test.sql` — pgTAP với fixture transaction + ROLLBACK; bao gồm Owner/Member/Viewer, tenant isolation, assignment, completion, project/task archive/restore và Workspace archive.
- Chạy bộ Node tổng: `npm test`.
- Chạy kiểm tra TypeScript: `npm run typecheck`.
- Chạy lint: `npm run lint`.
- Build production: `npm run build`.

SQL pgTAP chỉ chạy trên PostgreSQL test database cô lập đã được phê duyệt. Không chạy fixture hoặc migration test trên Supabase Hosted. Nếu không có database test riêng, pgTAP phải được đánh dấu SKIP, không được tính là PASS.

## Triển khai có kiểm soát

Installer chỉ sao lưu và cập nhật source ở local repo. Migration được chép vào thư mục source nhưng không apply; không commit, push, deploy hoặc ghi dữ liệu Hosted. Sau khi người vận hành xem xét diff và chấp nhận migration mới, mới thực hiện theo quy trình migration của dự án, rồi deploy ứng dụng. Cho đến khi migration được áp dụng ở môi trường đích, giao diện source mới chưa hoạt động với database cũ.
