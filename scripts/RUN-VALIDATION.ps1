$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $ProjectRoot

function Invoke-NpmStep {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string[]]$Arguments
    )

    Write-Host "`n========================================" -ForegroundColor DarkGray
    Write-Host "RUN: $Name" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor DarkGray

    & npm @Arguments
    $ExitCode = $LASTEXITCODE
    if ($ExitCode -ne 0) {
        throw "$Name thất bại (exit code $ExitCode). Đã dừng tại bước lỗi đầu tiên."
    }

    Write-Host "PASS: $Name" -ForegroundColor Green
}

try {
    Invoke-NpmStep -Name "Unit / source tests" -Arguments @("test")
    Invoke-NpmStep -Name "TypeScript typecheck" -Arguments @("run", "typecheck")
    Invoke-NpmStep -Name "ESLint" -Arguments @("run", "lint")
    Invoke-NpmStep -Name "Dependency vulnerability audit" -Arguments @("audit", "--audit-level=moderate")
    Invoke-NpmStep -Name "Production build" -Arguments @("run", "build")
    Invoke-NpmStep -Name "Production smoke test" -Arguments @("run", "test:smoke")

    Write-Host "`nALL VALIDATION STEPS PASSED" -ForegroundColor Green
    exit 0
}
catch {
    Write-Host "`nVALIDATION FAILED: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
