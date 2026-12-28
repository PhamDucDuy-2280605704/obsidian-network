[CmdletBinding()]
param(
    [string]$OutputRoot = 'D:\Dowloads'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$reportRoot = Join-Path $OutputRoot "obsidian-final-closeout-reports-$stamp"
New-Item -ItemType Directory -Path $reportRoot -Force | Out-Null

function Invoke-Checked([string]$Label, [scriptblock]$Command) {
    Write-Host "`n===== RUN: $Label =====" -ForegroundColor Cyan
    & $Command
    $code = $LASTEXITCODE
    if ($null -ne $code -and $code -ne 0) { throw "$Label failed (exit code $code)." }
    Write-Host "PASS: $Label" -ForegroundColor Green
}

if (-not (Test-Path -LiteralPath '.\scripts\RUN-VALIDATION.ps1' -PathType Leaf)) {
    throw 'Missing scripts\RUN-VALIDATION.ps1.'
}
$requiredAudits = @(
    '.\scripts\security-entrypoint-audit.mjs',
    '.\scripts\rpc-callsite-audit.mjs',
    '.\scripts\security-definer-rpc-audit.mjs',
    '.\scripts\permission-matrix-e2e.mjs'
)
foreach ($path in $requiredAudits) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing required audit script: $path" }
}

Write-Host 'FINAL CLOSEOUT - local checks, public GET/browser acceptance and source-only security reports' -ForegroundColor Cyan
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\scripts\RUN-VALIDATION.ps1'
if ($LASTEXITCODE -ne 0) { throw 'Full project validation failed.' }

Invoke-Checked 'Public Production HTTP + browser acceptance (GET only)' { npm run test:production }
Invoke-Checked 'Server Action / Route Handler source inventory' { node '.\scripts\security-entrypoint-audit.mjs' --output (Join-Path $reportRoot 'security-entrypoint-audit.md') }
Invoke-Checked 'RPC caller / trust-boundary source inventory' { node '.\scripts\rpc-callsite-audit.mjs' --output (Join-Path $reportRoot 'rpc-callsite-audit.md') }
Invoke-Checked 'SECURITY DEFINER source / ACL-migration inventory' { node '.\scripts\security-definer-rpc-audit.mjs' --output (Join-Path $reportRoot 'security-definer-rpc-audit.md') }

$configPath = Join-Path $root '.env.e2e.local'
if (Test-Path -LiteralPath $configPath) {
    $config = Get-Content -LiteralPath $configPath -Raw
    $hasOptIn = $config -match '(?m)^E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=YES\s*$' -and
        $config -match '(?m)^E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES\s*$'
    $requiredE2EKeys = @(
        'E2E_OWNER_EMAIL', 'E2E_OWNER_PASSWORD',
        'E2E_MEMBER_EMAIL', 'E2E_MEMBER_PASSWORD',
        'E2E_VIEWER_EMAIL', 'E2E_VIEWER_PASSWORD',
        'E2E_ADMIN_EMAIL', 'E2E_ADMIN_PASSWORD',
        'E2E_WORKSPACE_ID', 'E2E_WORKSPACE_SLUG',
        'E2E_FOREIGN_WORKSPACE_ID', 'E2E_FOREIGN_WORKSPACE_SLUG'
    )
    $hasCompleteConfig = $true
    foreach ($key in $requiredE2EKeys) {
        $entry = [regex]::Match($config, '(?m)^' + [regex]::Escape($key) + '=(.*)$')
        if (-not $entry.Success) {
            $hasCompleteConfig = $false
            break
        }
        $value = $entry.Groups[1].Value.Trim().Trim('"').Trim("'")
        if ([string]::IsNullOrWhiteSpace($value)) {
            $hasCompleteConfig = $false
            break
        }
    }
    if ($hasOptIn -and $hasCompleteConfig) {
        Invoke-Checked 'Authenticated permission matrix (local production server + Hosted Auth sign-in; dedicated accounts only)' { node '.\scripts\run-permission-matrix-e2e.mjs' }
    } else {
        Write-Host 'SKIP: permission matrix; requires both explicit YES flags and all four dedicated test accounts plus two Workspace IDs/slugs. No Auth sign-in was attempted.' -ForegroundColor Yellow
    }
} else {
    Write-Host 'SKIP: permission matrix; .env.e2e.local is not configured. See docs\FINAL-CLOSEOUT-RUNBOOK.md.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'AUTOMATED FINAL CLOSEOUT CHECKS COMPLETED.' -ForegroundColor Green
Write-Host "Static audit reports: $reportRoot" -ForegroundColor Cyan
Write-Host 'This is not a sign-off for destructive business flows, full CSP review, backup/restore, or field Web Vitals.' -ForegroundColor Yellow
