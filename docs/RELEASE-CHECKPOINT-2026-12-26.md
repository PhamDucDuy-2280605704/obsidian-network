# Cập nhật trạng thái release — 26/12/2026

## GitHub và CI

- Repository: `PhamDucDuy-2280605704/obsidian-network`.
- Branch: `master`.
- Commit được xác minh: `53344cba39ab5276b0c53fa976d401329b94570f` — `Bổ sung xác nhận an toàn khi lưu trữ và khôi phục workspace`.
- GitHub Actions Quality run: `51952478331` — **SUCCESS**.
- Node tests: **180 tổng**, **178 PASS**, **0 FAIL**, **2 SKIP**. Hai test SKIP yêu cầu PostgreSQL/Supabase Local; không tính là PASS.
- TypeScript typecheck: PASS.
- ESLint: PASS.
- `npm audit --audit-level=high`: PASS, 0 vulnerabilities.
- Production build: PASS.
- Production smoke test: PASS. Các route công khai/login trả 200; route cần session chuyển hướng login theo kỳ vọng; route không tồn tại trả 404.

CI job: https://github.com/PhamDucDuy-2280605704/obsidian-network/actions/runs/51952478331
Commit: https://github.com/PhamDucDuy-2280605704/obsidian-network/commit/53344cba39ab5276b0c53fa976d401329b94570f

## Vercel Production

- Project: `obsidian-network`.
- Deployment: `dpl_2U1aTXwdTWCveqYHxBpFqcT7ACrt`.
- State: **READY**.
- Source: `master` / commit `53344cba39ab5276b0c53fa976d401329b94570f`.
- Production aliases reported by Vercel: `obsidian-network-two.vercel.app` và `obsidian-network-git-master-phamducduy.vercel.app`.
- Deployment detail: https://vercel.com/phamducduy/obsidian-network/2U1aTXwdTWCveqYHxBpFqcT7ACrt

### Deployment Protection — cần lưu ý trước khi mở công khai

Vercel project đang có `ssoProtection.enabled = true` và `deploymentType = all_except_custom_domains` (Standard Protection). Danh sách domain của project tại lần kiểm tra này chỉ hiển thị các địa chỉ `vercel.app`; không thấy custom domain riêng. Theo tài liệu Vercel, scope Standard Protection yêu cầu xác thực đối với generated deployment URLs và loại trừ custom domains khỏi lớp bảo vệ này. Vì vậy không được mặc định rằng người dùng bên ngoài có thể mở các alias `vercel.app` mà không đăng nhập Vercel.

Tài liệu: https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication

**Không tự tắt Vercel Authentication hoặc thay scope.** Trước khi public launch, cần chọn/đăng ký domain mà chủ dự án kiểm soát, gắn domain vào Production, rồi xác minh lại DNS/HTTPS, Supabase Auth Site URL + Redirect URLs, `WORKSPACE_APP_URL`, email sender và các luồng login/email. Chỉ thay đổi Deployment Protection sau khi xác định rõ domain public và chấp thuận rủi ro.

Thử mở alias từ một browser không có session Vercel trong lượt kiểm tra này không lấy được trang; nguyên nhân chưa được khẳng định độc lập. CI smoke test chỉ xác nhận ứng dụng chạy và route behavior trong môi trường CI, không phải browser acceptance trên domain production.

## Những gì chưa được nghiệm thu

- Email invitation thật và accept invitation bằng hai tài khoản thử nghiệm.
- System notification mutation acceptance với Admin và recipient test account.
- Account deletion browser/email flow trên tài khoản thử nghiệm riêng.
- Full responsive và accessibility acceptance trên các viewport/keyboard.
- Hai test PostgreSQL Local tiếp tục SKIP vì workflow không cấu hình Supabase Local.
- CSP/HSTS, backup/restore drill, monitoring/incident response và public custom-domain acceptance.

Không có Supabase migration, SQL/data write, Auth user mutation, email gửi thật, Vercel environment/settings/domain mutation hoặc deployment mutation trong đợt xác minh này. Deployment READY không đồng nghĩa mọi luồng nghiệp vụ đã được nghiệm thu hoặc website đã sẵn sàng mở công khai.

## Hướng xử lý tiếp theo

1. Quyết định custom domain sẽ dùng cho OBSIDIAN NETWORK.
2. Gắn domain vào Vercel Production và kiểm tra trạng thái DNS/SSL.
3. Đối chiếu Auth redirect + email URL với domain đã chọn.
4. Chuẩn bị test accounts và inbox kiểm thử riêng; chỉ chạy các luồng tạo/xóa dữ liệu sau khi xác nhận môi trường/đối tượng thử nghiệm.
5. Hoàn tất responsive/accessibility và security release checklist.
