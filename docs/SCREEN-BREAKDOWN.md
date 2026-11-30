# Screen Breakdown

## Public

Home; login/register; forgot/reset/verify; privacy/terms; not-found/error. Nội dung pháp lý phải trung thực, không tự bịa pháp nhân hoặc thông tin liên hệ.

## Authenticated shell

Header account/notifications; sidebar Dashboard/Workspaces/Notifications/Account; mobile navigation accessible.

## Dashboard

Personal summary; recent workspaces; roles; unread/recent notifications; empty state.

## Account

Profile/security; request account deletion; trạng thái request và thông tin hướng dẫn. Không hiển thị thao tác xóa ngay khi submit request; không hiển thị trường review nội bộ.

## Workspace

List/create; overview/settings; members and role actions. Owner xem danh sách thành viên của Workspace hiện tại, gửi invitation và gỡ membership trong đúng Workspace đó. Hành động gỡ chỉ áp dụng cho liên kết membership, không xóa tài khoản hoặc membership ở Workspace khác. Không hiển thị thao tác gỡ cho Owner hiện tại; chuyển quyền phải theo flow riêng. Chỉ Owner được mời thành viên; role invitation chỉ là Member hoặc Viewer. Invitation status/expiry/revoke; expiry 7 ngày; archive/restore confirmation. Archived Workspace hiển thị trạng thái rõ và không cho ordinary writes.

## Notifications

Inbox, unread, type filter, cursor pagination, mark one/all read, preferences; Workspace event content tách khỏi inbox/read state. Security/access notices luôn bật.

## Admin

Overview aggregates thật; users; Workspace operational metadata; Platform Admin; account deletion request queue/review/decision/fulfil; read-only paginated audit/security logs. Platform Admin có thể đọc private Workspace content theo policy cấp nền tảng; màn hình quản trị phải giữ read-only trừ khi có quyền mutation riêng được duyệt. Account deletion queue chỉ hiện metadata cần thiết cho việc review.

Mỗi screen cần loading, empty, error, unauthorized và responsive states. Không dùng mock data trong production UI. Notifications và Admin thuộc các module sau; Module 4 cung cấp Workspace list/create, switcher, settings, membership, invitation, ownership transfer và archive/restore.
