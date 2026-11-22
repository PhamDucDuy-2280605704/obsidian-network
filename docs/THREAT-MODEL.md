# Threat Model

| Rủi ro | Tác động | Kiểm soát | Kiểm thử |
|---|---|---|---|
| Client giả role | Privilege escalation | Server authorization + RLS, không tin `user_metadata` | Negative tests mọi role mutation |
| Cross-workspace IDOR | Rò rỉ/sửa dữ liệu | Membership-scoped RLS | Hai Workspace độc lập; cross-read/write bị deny |
<!-- OBSIDIAN OWNER MEMBERSHIP THREAT START -->
| Owner gỡ thành viên chéo Workspace | Owner ở A dùng ID của B để xóa membership ngoài phạm vi | Server authorization + RLS gắn actor Owner và target membership cùng `workspace_id`; chỉ xóa join row của Workspace hiện tại | Owner A gỡ target A thành công; cùng request giả mạo B bị deny; membership B, `auth.users` và `profiles` không đổi |
<!-- OBSIDIAN OWNER MEMBERSHIP THREAT END -->

| Invitation replay/theft | Join trái phép | Token hash, 7-day expiry, one-time accept, email match | Replay/expired/revoked/wrong-email/concurrent accept |
| Invitation gửi giả thành công | Mất lời mời | Chỉ ghi sent sau provider result; retry/idempotency | Provider fail/timeout/retry |
| Bootstrap secret lộ | Chiếm Platform Admin | Server-only, one-time, không log | Missing/wrong/used/race |
| Nhiều Owner/không có Owner | Mất invariant quản trị Workspace | Unique partial index + transaction/row lock | Concurrent transfer/remove/role change |
| Archive bị bypass | Sửa dữ liệu ngoài ý muốn | Server + RLS chặn write/invite khi archived | Direct API/SQL policy negative tests |
| Xóa Owner cuối | Workspace mồ côi | Không remove/disable Owner cuối; transfer trước | Attempt remove last owner, account-deletion preflight |
| Xóa Platform Admin cuối | Lockout nền tảng | Last-admin invariant | Attempt remove final admin |
| Admin privacy overreach | Rò rỉ nội dung | Metadata-only by default; quyền riêng | Admin denied private content |
| Account deletion giả mạo | Xóa tài khoản người khác | User-scoped insert/read; requester từ `auth.uid()` | Spoof user ID và cross-user read |
| Account deletion tự fulfil | Xóa trái phép | User không update status/reviewer/fulfilled; Platform Admin server-only | Direct client mutation denied |
| Account deletion concurrency | Hai reviewer xử lý chồng chéo | State transition atomic, lock/version check, audit | Concurrent approve/reject/fulfil |
| Account deletion bỏ sót Owner | Workspace mất Owner | Preflight Owner check và chuyển quyền trước fulfil | Request bởi Owner; blocked until transfer |
| Retention/deletion mismatch | Xóa nhầm dữ liệu cần lưu hoặc giữ quá lâu | Approved retention matrix, legal-hold gate, audit | Verify per data category and backup policy |
| Session/cache mix-up | Lộ dữ liệu user khác | SSR session, identity-scoped cache | Account switching |
| SQL injection | Database compromise | Parameterized queries, schema validation | Injection tests |
| Audit tampering | Mất accountability | Append-only, trusted write path | Client update/delete denied |
| Secret trong logs | Lộ credentials | Allowlist/redaction | Log scan |
| Invitation brute force | Abuse | High entropy, rate limit | Rate-limit tests |

Rate limiting, email delivery, account-deletion SLA, retention/anonymization, backup erasure và legal hold cần quyết định hạ tầng/chính sách riêng; không giả định đã có.
