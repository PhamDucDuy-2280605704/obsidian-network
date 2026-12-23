$ErrorActionPreference = "Stop"

[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot

function Fail-Run {
    param([string]$Message)
    Write-Host "`nE2E DUNG AN TOAN: $Message" -ForegroundColor Red
    throw $Message
}

function Parse-StatusEnvironment {
    param([string[]]$Lines)

    $values = @{}
    foreach ($rawLine in $Lines) {
        $line = [string]$rawLine
        if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)\s*$') {
            $name = $matches[1]
            $value = $matches[2].Trim()
            if ($value.Length -ge 2) {
                if (
                    ($value.StartsWith('"') -and $value.EndsWith('"')) -or
                    ($value.StartsWith("'") -and $value.EndsWith("'"))
                ) {
                    $value = $value.Substring(1, $value.Length - 2)
                }
            }
            $values[$name] = $value
        }
    }
    return $values
}

function Restore-EnvironmentVariable {
    param(
        [string]$Name,
        [hashtable]$Previous
    )

    if ($Previous.ContainsKey($Name)) {
        if ($null -eq $Previous[$Name]) {
            Remove-Item -LiteralPath "Env:$Name" -ErrorAction SilentlyContinue
        } else {
            Set-Item -LiteralPath "Env:$Name" -Value $Previous[$Name]
        }
    }
}

$environmentNames = @(
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "E2E_APP_PORT",
    "NEXT_TELEMETRY_DISABLED"
)

$previousEnvironment = @{}
foreach ($name in $environmentNames) {
    $item = Get-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue
    if ($null -eq $item) {
        $previousEnvironment[$name] = $null
    } else {
        $previousEnvironment[$name] = $item.Value
    }
}

$exitCode = 1

try {
    Write-Host "OBSIDIAN NETWORK - AUTH ISOLATION E2E" -ForegroundColor Cyan
    Write-Host "Project: $projectRoot"

    if (-not (Test-Path -LiteralPath ".\package.json" -PathType Leaf)) {
        Fail-Run "Khong tim thay package.json. Hay chay script tu dung project Obsidian Network."
    }
    if (-not (Test-Path -LiteralPath ".\scripts\auth-isolation-e2e.cjs" -PathType Leaf)) {
        Fail-Run "Thieu scripts/auth-isolation-e2e.cjs. Hay giai nen bo E2E kit vao project root."
    }
    if (-not (Test-Path -LiteralPath ".\node_modules\next\dist\bin\next" -PathType Leaf)) {
        Fail-Run "Chua co Next.js trong node_modules. Hay chay npm ci truoc."
    }

    Write-Host "`n[1/5] Kiem tra Supabase Local..." -ForegroundColor Yellow

    # Capture native stdout/stderr through .NET instead of PowerShell's native
    # stderr error records. Some Supabase CLI versions print harmless
    # "Stopped services" notices to stderr even when `status` exits with code 0.
    $statusProcessInfo = New-Object System.Diagnostics.ProcessStartInfo
    $statusProcessInfo.FileName = $env:ComSpec
    if ([string]::IsNullOrWhiteSpace($statusProcessInfo.FileName)) {
        $statusProcessInfo.FileName = "cmd.exe"
    }
    $statusProcessInfo.Arguments = '/d /s /c "npx.cmd supabase status -o env --override-name auth.publishable_key=PUBLISHABLE_KEY"'
    $statusProcessInfo.WorkingDirectory = $projectRoot
    $statusProcessInfo.UseShellExecute = $false
    $statusProcessInfo.CreateNoWindow = $true
    $statusProcessInfo.RedirectStandardOutput = $true
    $statusProcessInfo.RedirectStandardError = $true

    $statusProcess = New-Object System.Diagnostics.Process
    $statusProcess.StartInfo = $statusProcessInfo
    try {
        if (-not $statusProcess.Start()) {
            Fail-Run "Khong khoi dong duoc Supabase CLI qua cmd.exe."
        }
        $statusStdoutTask = $statusProcess.StandardOutput.ReadToEndAsync()
        $statusStderrTask = $statusProcess.StandardError.ReadToEndAsync()
        $statusProcess.WaitForExit()
        $statusStdout = $statusStdoutTask.GetAwaiter().GetResult()
        $statusStderr = $statusStderrTask.GetAwaiter().GetResult()
        $statusExit = $statusProcess.ExitCode
    }
    finally {
        $statusProcess.Dispose()
    }

    if (-not [string]::IsNullOrWhiteSpace($statusStderr)) {
        Write-Host "Supabase CLI co thong bao (stderr):" -ForegroundColor DarkYellow
        Write-Host $statusStderr.Trim() -ForegroundColor DarkYellow
    }

    if ($statusExit -ne 0) {
        # Never echo env output here: it may contain service-role/secret keys.
        $safeError = ($statusStderr -split "`r?`n" |
            Where-Object { $_ -notmatch '^\s*(SERVICE_ROLE_KEY|ANON_KEY|PUBLISHABLE_KEY|JWT_SECRET|SECRET_KEY)=' }) -join "`n"
        if ([string]::IsNullOrWhiteSpace($safeError)) {
            $safeError = "Supabase CLI status returned a non-zero exit code."
        }
        Fail-Run "Khong doc duoc Supabase Local status (exit $statusExit). $safeError"
    }

    $statusLines = @(
        ($statusStdout -split "`r?`n")
        ($statusStderr -split "`r?`n")
    )
    $status = Parse-StatusEnvironment -Lines $statusLines
    $apiUrl = $status["API_URL"]
    $publishableKey = $status["PUBLISHABLE_KEY"]

    if (-not $apiUrl) {
        Fail-Run "Supabase CLI khong tra API_URL. Khong the xac nhan project Local."
    }
    if (-not $publishableKey -or -not $publishableKey.StartsWith("sb_publishable_")) {
        Fail-Run "Supabase CLI khong tra PUBLISHABLE_KEY dang sb_publishable_. Khong dung ANON_KEY thay the vi app dang tu choi legacy key."
    }

    try {
        $parsedApi = [System.Uri]$apiUrl
    } catch {
        Fail-Run "API_URL tu Supabase CLI khong hop le."
    }

    $loopbackHosts = @("127.0.0.1", "localhost", "::1")
    if ($parsedApi.Scheme -ne "http" -or $parsedApi.Host -notin $loopbackHosts) {
        Fail-Run "Tu choi chay: Supabase CLI khong tro den loopback Local. Origin nhan duoc: $($parsedApi.GetLeftPart([System.UriPartial]::Authority))"
    }

    # Override only this PowerShell process. The user's .env.local is never modified.
    $env:NEXT_PUBLIC_SUPABASE_URL = $parsedApi.GetLeftPart([System.UriPartial]::Authority)
    $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $publishableKey
    $env:NEXT_TELEMETRY_DISABLED = "1"

    Write-Host "Supabase target: $($parsedApi.GetLeftPart([System.UriPartial]::Authority)) (LOCAL LOOPBACK)" -ForegroundColor Green
    Write-Host "Khong sua .env.local va khong reset database." -ForegroundColor Green

    Write-Host "`n[2/5] Chuan bi tai khoan thu nghiem..." -ForegroundColor Yellow
    Write-Host "Khong can mat khau Admin that. E2E se tao mot Platform Admin tam thoi trong Supabase Local va thu hoi role/xoa tai khoan khi cleanup." -ForegroundColor Green

    $env:E2E_APP_PORT = "3199"

    Write-Host "`n[3/5] Cai Playwright neu project chua co..." -ForegroundColor Yellow
    if (-not (Test-Path -LiteralPath ".\node_modules\playwright\package.json" -PathType Leaf)) {
        & npm.cmd install --save-dev --save-exact playwright
        if ($LASTEXITCODE -ne 0) {
            Fail-Run "npm install Playwright that bai. Khong co E2E nao duoc chay."
        }
    } else {
        Write-Host "Playwright da duoc cai trong project." -ForegroundColor Green
    }

    Write-Host "`n[4/5] Dam bao Chromium dung voi Playwright..." -ForegroundColor Yellow
    & npx.cmd playwright install chromium
    if ($LASTEXITCODE -ne 0) {
        Fail-Run "Khong cai duoc Chromium cho Playwright."
    }

    Write-Host "`n[5/5] Chay E2E User/Admin..." -ForegroundColor Yellow
    & node ".\scripts\auth-isolation-e2e.cjs"
    $exitCode = $LASTEXITCODE

    if ($exitCode -eq 0) {
        Write-Host "`nKET QUA: TAT CA E2E PASS." -ForegroundColor Green
    } else {
        Write-Host "`nKET QUA: E2E CO TEST THAT BAI. Ma thoat: $exitCode" -ForegroundColor Red
    }
}
finally {
    foreach ($name in $environmentNames) {
        Restore-EnvironmentVariable -Name $name -Previous $previousEnvironment
    }
}

if ($exitCode -ne 0) {
    throw "Auth isolation E2E that bai (exit code $exitCode)."
}
