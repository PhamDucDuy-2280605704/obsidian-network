# Security & Threat Model — OBSIDIAN NETWORK

## Nguyên tắc bảo mật

- Server-side AuthN/AuthZ là nguồn quyết định quyền; RLS, constraints, triggers và RPC bảo vệ database.
- Không dùng `user_metadata` hoặc role do browser gửi để quyết định authorization.
- Platform Admin tách khỏi Workspace roles `owner`, `member`, `viewer`.
- User Portal và Admin Portal có cookie/session riêng.
- Không đưa service-role key vào client, `NEXT_PUBLIC_*`, ZIP chia sẻ, logs hoặc tài liệu.
- Invitation token chỉ lưu SHA-256 hash, mặc định hết hạn 7 ngày, accept một lần và phải khớp email đã xác minh.
- Archive giữ dữ liệu; không physical-delete Workspace trong release hiện tại.
- Account Deletion là email confirmation có token một lần 30 phút và resend cooldown 2 phút. GET chỉ render; POST tường minh mới gọi Auth Admin delete. Không có Admin approve/reject queue trong source hiện tại.
- System notification inbox/read markers/preferences thuộc recipient. Admin service RPC tạo/xóa notification phải ghi audit atomic.
- Không ghi password, token, cookie, SMTP credentials hoặc secret vào audit/log.

## Threat model

| Rủi ro | Kiểm soát bắt buộc | Kiểm thử |
|---|---|---|
| Client giả role / privilege escalation | Server authorization + RLS; không tin metadata do client sửa | Negative tests cho từng role mutation |
| Cross-Workspace IDOR | Membership, actor và target cùng `workspace_id` | Hai Workspace độc lập; cross-read/write bị deny |
| Owner A thao tác Workspace B | Owner check trong server/RPC theo đúng Workspace | Request giả mạo B bị deny; membership/Auth/Profile không đổi |
| Invitation replay/theft | Random token, chỉ lưu hash, expiry, revoke, email match, one-time accept | Wrong-email, unverified, expired, revoked, replay, resend rotation |
| Invitation báo gửi thành công giả | Chỉ ghi `sent` sau provider result; safe retry/idempotency | Provider failure/timeout/retry |
| Nhiều Owner hoặc không có Owner | Transaction/row lock, unique/deferred constraints | Concurrent transfer/remove/role change |
| Archive bị bypass | Server + RLS/RPC chặn ordinary writes/invitations | Direct API/database negative tests |
| Xóa Owner/Platform Admin cuối | Invariant cuối cùng; chuyển Owner trước khi xóa account | Last-owner/last-admin negative tests |
| Account deletion giả mạo | Request gắn với `auth.uid()`, token hash one-use, explicit POST | Spoof ID, cross-user read, wrong/expired/replay token |
| Account deletion concurrency | Atomic state transition và service-role finalizer | Concurrent/retry/idempotency tests |
| Admin privacy overreach | Đọc và mutation là hai capability độc lập, audit | Non-admin/admin scope tests |
| Session/cache mix-up | Cookie tách portal, identity-scoped SSR/cache | User/Admin switch và logout isolation |
| SQL injection | Parameterized queries, schema validation | Injection probes |
| Audit tampering / secret logging | Trusted append path, redaction, client write denied | Direct mutation denied và log scan |

Rate limiting, retention/anonymization, backup erasure và legal hold cần quyết định hạ tầng/chính sách riêng; không giả định đã có.

## Supabase Hosted — read-only review 27/12/2026

Project `bgmyndhwlkglqrvfunsx`, PostgreSQL 17.12, region `ap-southeast-2`, status `ACTIVE_HEALTHY`.

| Kiểm tra | Kết quả đọc được |
|---|---:|
| Source migrations khớp Hosted migration history | 12/12 |
| Public tables | 16 |
| Tables có RLS | 16/16 |
| Public SECURITY DEFINER functions | 36 |
| SECURITY DEFINER có `search_path = ''` | 36/36 |
| EXECUTE cho `anon` | 0 |
| EXECUTE cho `authenticated` | 31 |
| EXECUTE cho `service_role` | 4 |
| Tables RLS-enabled không policy và vẫn cấp CRUD trực tiếp cho anon/authenticated | 0 |
| Health Advisor findings | 0 |

31 SECURITY DEFINER functions cho `authenticated` là RPC entry points; truy vấn định nghĩa cho thấy các entry points này có kiểm tra identity/role/scope. Không bulk-revoke các hàm này: một số là đường truy cập nghiệp vụ của Workspace/Notifications. Năm hàm khác nhau không có actor-check marker vì chúng là server-only/service-role hoặc trigger path; quyền EXECUTE được giới hạn tương ứng.

Security Advisor vẫn cảnh báo:
- 31 authenticated-callable SECURITY DEFINER functions: cần giữ kiểm tra từng caller/guard, không xem số lượng warning là bằng chứng đủ về exploitability.
- 6 bảng RLS không có policy: catalog kiểm tra không có direct CRUD grants cho `anon` hoặc `authenticated`.
- Leaked Password Protection hiện đang disabled.
- Performance Advisor đánh dấu 6 indexes chưa được sử dụng; không drop chỉ dựa trên một snapshot.

Đây là kiểm tra catalog/Advisor chỉ đọc tại thời điểm nêu trên, không phải pentest hoặc pgTAP toàn diện. Không có DDL, DML, grants, RLS, Auth settings hay dữ liệu Hosted nào được thay đổi trong lần review này.

## Quy tắc xử lý security findings

1. Đọc function/policy/grant và caller trước khi sửa.
2. Phân biệt RPC client-callable có auth guard với server-only RPC; không thu hồi quyền hàng loạt.
3. Với RLS no-policy tables, xác nhận direct grants trước khi tạo policy.
4. Không drop index chỉ vì Advisor nói unused; phải xem workload/query plan.
5. Chỉ chuyển CSP Report-Only sang enforcing sau khi review đầy đủ các violation trên Auth, User, Admin, Supabase Realtime/Storage và có rollback plan.
6. Không apply migration hoặc thay đổi Supabase Hosted security settings khi chưa được phê duyệt rõ ràng.
