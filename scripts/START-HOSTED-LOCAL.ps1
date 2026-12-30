param(
    [string]$RepoRoot = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'

$expectedUrl = 'https://bgmyndhwlkglqrvfunsx.supabase.co'
$expectedPublishableKey = 'sb_publishable_fr2qtTI2oEBdcEZX4rauQQ_rjo8rscT'

if (-not (Test-Path -LiteralPath $RepoRoot -PathType Container)) {
    throw "Không tìm thấy repository: $RepoRoot"
}
Set-Location -LiteralPath $RepoRoot

$envPath = Join-Path $RepoRoot '.env.local'
if (-not (Test-Path -LiteralPath $envPath -PathType Leaf)) {
    throw 'Thiếu .env.local. Hãy chạy gói Hosted Recovery để cấu hình trước.'
}

function Read-DotEnvValue {
    param(
        [string[]]$Lines,
        [string]$Name
    )

    $pattern = '^\s*' + [regex]::Escape($Name) + '\s*=\s*(.*?)\s*$'
    $values = @()
    foreach ($line in $Lines) {
        if ($line -match $pattern) {
            $value = $Matches[1].Trim()
            if (
                ($value.StartsWith('"') -and $value.EndsWith('"')) -or
                ($value.StartsWith("'") -and $value.EndsWith("'"))
            ) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            $values += $value
        }
    }

    if ($values.Count -ne 1) {
        throw "Biến $Name phải xuất hiện đúng một lần trong .env.local."
    }
    return [string]$values[0]
}

$lines = [System.IO.File]::ReadAllLines($envPath)
$url = Read-DotEnvValue -Lines $lines -Name 'NEXT_PUBLIC_SUPABASE_URL'
$publishableKey = Read-DotEnvValue -Lines $lines -Name 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
$secretKey = Read-DotEnvValue -Lines $lines -Name 'SUPABASE_SECRET_KEY'
$appUrl = Read-DotEnvValue -Lines $lines -Name 'WORKSPACE_APP_URL'

if ($url -cne $expectedUrl) {
    throw 'Từ chối chạy: .env.local không trỏ đúng Supabase Hosted project đã xác minh.'
}
if ($publishableKey -cne $expectedPublishableKey) {
    throw 'Từ chối chạy: publishable key không khớp project Hosted đã xác minh.'
}
if ($secretKey -notmatch '^sb_secret_[A-Za-z0-9_-]{20,}$') {
    throw 'SUPABASE_SECRET_KEY không đúng định dạng sb_secret_.'
}
if ($appUrl -cne 'http://localhost:3000') {
    throw 'WORKSPACE_APP_URL phải là http://localhost:3000 khi chạy giao diện local.'
}

# Override any inherited Local process variables. The secret is never printed.
$env:NEXT_PUBLIC_SUPABASE_URL = $url
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $publishableKey
$env:SUPABASE_SECRET_KEY = $secretKey
$env:WORKSPACE_APP_URL = $appUrl
Remove-Item Env:\SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
$env:OBSIDIAN_PG_TEST_LOCAL = '0'
Remove-Item Env:\OBSIDIAN_PG_TEST_CONTAINER -ErrorAction SilentlyContinue

Write-Host 'Supabase target: Hosted project bgmyndhwlkglqrvfunsx' -ForegroundColor Green
Write-Host 'Publishable key: validated (not displayed).' -ForegroundColor Green
Write-Host 'Server secret: validated (not displayed).' -ForegroundColor Green
Write-Host 'Starting local Next.js at http://localhost:3000 ...' -ForegroundColor Cyan

$previousErrorActionPreference = $ErrorActionPreference
try {
    $ErrorActionPreference = 'Continue'
    & npm run dev
    $exitCode = $LASTEXITCODE
}
finally {
    $ErrorActionPreference = $previousErrorActionPreference
    $secretKey = $null
}

exit $exitCode
