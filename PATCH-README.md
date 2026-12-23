# OBSIDIAN NETWORK — Patch 11: tài liệu đúng trạng thái, kiểm tra trên project thật và công cụ đối chiếu

Nền tảng: GitHub `master` + Patch 1–10 đã áp dụng. **Patch này không đổi mã chạy của ứng dụng và không có migration.**

## Nội dung
1. `tests/route-links.test.mjs`: test của Patch 3 bị thiếu trên máy anh (npm test ra 78 thay vì 80). Cấp lại.
2. `README.md` làm mới: bản cũ vẫn ghi Module 5, 6 "chưa triển khai", "chưa tạo Supabase Hosted Project" và hướng dẫn `APPLY-MODULE4.ps1`.
3. `docs/DEPLOYMENT.md` (mới): mọi biến môi trường mà mã đọc, điều gì xảy ra khi thiếu cấu hình, cách bật email lời mời bằng Resend, cấu hình Auth khi lên production, danh sách kiểm tra trước khi cho người dùng thật vào, các việc chưa làm.
4. `supabase/checks/platform_admin_production_readonly_checks.sql` (mới): kiểm tra cấu hình quyền **chỉ đọc**, chạy được trong SQL Editor của project thật.
5. `tests/auth-return-path.test.mjs`: bỏ cảnh báo `MODULE_TYPELESS_PACKAGE_JSON` trong log test (chạy trong tiến trình con `--no-warnings`), mọi khẳng định giữ nguyên và đã thử đột biến.
6. `tests/deployment-docs.test.mjs` (mới): mọi biến môi trường trong mã phải có trong tài liệu, README không còn câu lỗi thời, tài liệu không chứa khoá bí mật, bộ kiểm tra chỉ đọc thật sự chỉ đọc.
7. `docs/PLATFORM-ADMIN.md`: thêm mục kiểm tra trên project thật.
8. `MANIFEST-SHA256.txt`: SHA-256 (đã chuẩn hóa xuống dòng) của mọi file đã thay đổi trong cả 11 patch, để đối chiếu máy anh.

## File
MỚI:
   - `docs/DEPLOYMENT.md`
   - `supabase/checks/platform_admin_production_readonly_checks.sql`
   - `tests/deployment-docs.test.mjs`

SỬA (chỉ chép đè nếu SHA-256 local khớp; khác nghĩa là đã sửa riêng, hãy báo để gộp tay):
   - `README.md` = `677fdb8bf51cdf327c0d15f7868c681a1e858915cd1214c8a92cfe05812c59a6`
   - `docs/PLATFORM-ADMIN.md` = `3db08d3dc68f3c3274189feb40d33686674c26d07d3fa6aae9b76892e4e7435b`
   - `tests/auth-return-path.test.mjs` = `d907fdcc4cb96a0effcdc63927a2b1b613cf9be540a3ee9d43716b8f3b529fac`

CẤP LẠI (chép nếu chưa có; nếu đã có thì bỏ qua):
   - `tests/route-links.test.mjs`

Lưu ý: nếu trong máy anh ĐÃ có sẵn `docs/DEPLOYMENT.md` với nội dung khác, đừng ghi đè mà báo để em gộp.

## Đối chiếu máy anh với bản của em (PowerShell, chỉ đọc)
Trong thư mục dự án, chạy đoạn sau (thay đường dẫn tới file `MANIFEST-SHA256.txt` đã giải nén):
```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
$manifest = 'C:\đường-dẫn\MANIFEST-SHA256.txt'
$root = (Get-Location).Path
$sha = [Security.Cryptography.SHA256]::Create()
foreach ($line in Get-Content -LiteralPath $manifest -Encoding UTF8) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $expected, $rel = $line -split '  ', 2
  $full = Join-Path $root ($rel -replace '/', '\')
  if (-not [IO.File]::Exists($full)) { "THIẾU  $rel"; continue }
  $text = [IO.File]::ReadAllText($full) -replace "`r`n", "`n"
  $actual = ([BitConverter]::ToString($sha.ComputeHash([Text.UTF8Encoding]::new($false).GetBytes($text))) -replace '-', '').ToLower()
  if ($actual -ne $expected) { "KHÁC   $rel" }
}
'Xong. Không in dòng THIẾU/KHÁC nào nghĩa là máy anh khớp hoàn toàn.'
```
`THIẾU` = file chưa có; `KHÁC` = file có nhưng nội dung khác bản của em.

## Áp dụng
1. Giải nén ra thư mục tạm, chép file theo các mục trên (KHÔNG chép `PATCH-README.md` và `MANIFEST-SHA256.txt` vào dự án).
2. `npm run lint`, `npm test` (mong đợi 84 tests, 83 pass, 0 fail, 1 skipped), `npm run typecheck`, `npm run build`.
3. Chạy `supabase/checks/platform_admin_production_readonly_checks.sql` trong Supabase SQL Editor, gửi kết quả.

## Rollback
Xóa các file mới; Discard các file sửa trong GitHub Desktop.
