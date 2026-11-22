# Áp dụng OBSIDIAN NETWORK — full source package

ZIP chứa toàn bộ source project đã tích hợp tài liệu thiết kế và sửa cấu hình Tailwind CSS 4 cho Next.js 16; không phải patch rời. ZIP không chứa `.git`, `.next`, `node_modules`, `.vercel`, cache, `supabase/.temp` hoặc `.env.local`.

## Áp dụng trực tiếp vào thư mục dự án chính

1. Tải ZIP về `D:\Dowloads\OBSIDIAN-NETWORK-full-source-tailwind-fix.zip` (hoặc sửa biến `$Zip` cho đúng vị trí).
2. Dùng PowerShell 5.1. Script dưới đây backup project chính trước khi copy; giữ `.git`, `.env.local`, `.next`, `node_modules` cũ trong bước copy. `npm ci` ở bước sau sẽ cài lại dependencies đúng theo lockfile mới.
3. Script không chạy Git, Supabase Remote hay deploy.

```powershell
$ErrorActionPreference = 'Stop'
$Project = 'D:\Works\Projects\obsidian-network'
$Zip = 'D:\Dowloads\OBSIDIAN-NETWORK-full-source-tailwind-fix.zip'
$Time = Get-Date -Format 'yyyyMMdd-HHmmss'
$Work = Join-Path $env:TEMP "obsidian-network-apply-$Time"
$Backup = "$Project-backup-$Time"

if (!(Test-Path -LiteralPath $Project -PathType Container)) { throw "Không tìm thấy project: $Project" }
if (!(Test-Path -LiteralPath $Zip -PathType Leaf)) { throw "Không tìm thấy ZIP: $Zip" }
New-Item -ItemType Directory -Path $Work -Force | Out-Null
Expand-Archive -LiteralPath $Zip -DestinationPath $Work -Force
$Source = Join-Path $Work 'obsidian-network'
if (!(Test-Path (Join-Path $Source 'package.json')) -or !(Test-Path (Join-Path $Source 'postcss.config.mjs')) -or !(Test-Path (Join-Path $Source 'src'))) { throw 'Cấu trúc ZIP không hợp lệ; dừng áp dụng.' }

New-Item -ItemType Directory -Path $Backup -Force | Out-Null
robocopy $Project $Backup /E /R:2 /W:2 /XD .git .next node_modules .vercel coverage dist /XF .env.local .env.production.local
if ($LASTEXITCODE -ge 8) { throw "Backup thất bại: $LASTEXITCODE" }

robocopy $Source $Project /E /R:2 /W:2 /XD .git .next node_modules .vercel coverage dist /XF .env.local .env.production.local
if ($LASTEXITCODE -ge 8) { throw "Copy source thất bại: $LASTEXITCODE" }

Set-Location $Project
Write-Host "Source đã cập nhật. Backup: $Backup" -ForegroundColor Green
```

## Cài dependency và xác minh runtime

Chạy sau khi áp dụng xong:

```powershell
Set-Location 'D:\Works\Projects\obsidian-network'
npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci thất bại' }

# Kiểm tra Tailwind/PostCSS đã cài đúng
npm ls --depth=0
if ($LASTEXITCODE -ne 0) { throw 'Dependency tree cấp trực tiếp có lỗi' }

# Chạy dev server
npm run dev
```

Mở `http://localhost:3000`. Kỳ vọng trang chủ trả 200 và không còn lỗi `@tailwindcss/turbopack/dist/index.js`. Dừng server bằng Ctrl+C, rồi chạy QA đầy đủ:

```powershell
npm run lint
if ($LASTEXITCODE -ne 0) { throw 'lint failed' }
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw 'typecheck failed' }
npm test
if ($LASTEXITCODE -ne 0) { throw 'tests failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
npm run test:smoke
if ($LASTEXITCODE -ne 0) { throw 'smoke tests failed' }
npm audit
if ($LASTEXITCODE -ne 0) { throw 'npm audit failed' }
```

Không chạy `supabase db reset`, `migration up`, `db push`, Git hoặc deploy ở bước xác minh runtime này.
