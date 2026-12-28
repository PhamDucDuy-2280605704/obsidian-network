[CmdletBinding()]
param([string]$OutputRoot = 'D:\Dowloads')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
$reportRoot = Join-Path $OutputRoot ("obsidian-final-closeout-reports-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $reportRoot -Force | Out-Null

function Invoke-Checked([string]$Label, [scriptblock]$Command) {
    Write-Host "`n===== RUN: $Label =====" -ForegroundColor Cyan
    & $Command
    $code = $LASTEXITCODE
    if ($null -ne $code -and $code -ne 0) { throw "$Label failed (exit code $code)." }
    Write-Host "PASS: $Label" -ForegroundColor Green
}

if (-not (Test-Path -LiteralPath '.\scripts\RUN-VALIDATION.ps1' -PathType Leaf)) { throw 'Missing scripts\RUN-VALIDATION.ps1.' }
$audits = @('.\scripts\security-entrypoint-audit.mjs','.\scripts\rpc-callsite-audit.mjs','.\scripts\security-definer-rpc-audit.mjs')
foreach ($item in $audits) { if (-not (Test-Path -LiteralPath $item -PathType Leaf)) { throw "Missing audit script: $item" } }

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\scripts\RUN-VALIDATION.ps1'
if ($LASTEXITCODE -ne 0) { throw 'Full project validation failed.' }
Invoke-Checked 'Public Production HTTP + browser acceptance (GET only)' { npm run test:production }
Invoke-Checked 'Server Action / Route Handler source inventory' { node '.\scripts\security-entrypoint-audit.mjs' --output (Join-Path $reportRoot 'security-entrypoint-audit.md') }
Invoke-Checked 'RPC caller / trust-boundary source inventory' { node '.\scripts\rpc-callsite-audit.mjs' --output (Join-Path $reportRoot 'rpc-callsite-audit.md') }
Invoke-Checked 'SECURITY DEFINER source / ACL-migration inventory' { node '.\scripts\security-definer-rpc-audit.mjs' --output (Join-Path $reportRoot 'security-definer-rpc-audit.md') }

$configPath = Join-Path $root '.env.e2e.local'
if (Test-Path -LiteralPath $configPath) {
    $config = Get-Content -LiteralPath $configPath -Raw
    $optedIn = $config -match '(?m)^E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=YES\s*$' -and $config -match '(?m)^E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES\s*$'
    $keys = @('E2E_OWNER_EMAIL','E2E_OWNER_PASSWORD','E2E_MEMBER_EMAIL','E2E_MEMBER_PASSWORD','E2E_VIEWER_EMAIL','E2E_VIEWER_PASSWORD','E2E_ADMIN_EMAIL','E2E_ADMIN_PASSWORD','E2E_WORKSPACE_ID','E2E_WORKSPACE_SLUG','E2E_FOREIGN_WORKSPACE_ID','E2E_FOREIGN_WORKSPACE_SLUG')
    $complete = $true
    foreach ($key in $keys) {
        $match = [regex]::Match($config, '(?m)^' + [regex]::Escape($key) + '=(.*)$')
        if (-not $match.Success -or [string]::IsNullOrWhiteSpace($match.Groups[1].Value.Trim().Trim('"').Trim("'"))) { $complete = $false; break }
    }
    if ($optedIn -and $complete) {
        Invoke-Checked 'Authenticated permission matrix (dedicated accounts only)' { node '.\scripts\run-permission-matrix-e2e.mjs' }
    } else {
        Write-Host 'SKIP: permission matrix; both opt-in flags and all dedicated account/Workspace values are required. No Auth sign-in attempted.' -ForegroundColor Yellow
    }
} else {
    Write-Host 'SKIP: permission matrix; .env.e2e.local is not configured. No Auth sign-in attempted.' -ForegroundColor Yellow
}
Write-Host "AUTOMATED FINAL CLOSEOUT CHECKS COMPLETED. Reports: $reportRoot" -ForegroundColor Green
Write-Host 'Not a sign-off for destructive flows, full CSP review, backup/restore or field Web Vitals.' -ForegroundColor Yellow
