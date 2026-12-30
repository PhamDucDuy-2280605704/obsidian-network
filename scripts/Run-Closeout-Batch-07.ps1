# OBSIDIAN_CLOSEOUT_BATCH_07_RUNNER_V2
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$RepoRoot = 'D:\Works\Projects\obsidian-network',

    [Parameter(Mandatory = $false)]
    [string]$OutputRoot = 'D:\Dowloads'
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Continue'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$startedAt = Get-Date
$runStamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$runId = [guid]::NewGuid().ToString('N').Substring(0, 8)

try {
    $RepoRoot = [System.IO.Path]::GetFullPath($RepoRoot)
    $OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
} catch {
    throw "Invalid path parameter: $($_.Exception.Message)"
}

if (-not (Test-Path -LiteralPath $RepoRoot -PathType Container)) {
    throw "Repository folder not found: $RepoRoot"
}
if (-not (Test-Path -LiteralPath $OutputRoot -PathType Container)) {
    New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
}

$runRoot = Join-Path $OutputRoot "obsidian-closeout-batch-07-$runStamp-$runId"
$artifactsRoot = Join-Path $runRoot 'artifacts'
$logPath = Join-Path $runRoot 'run-final-closeout.log'
$reportPath = Join-Path $runRoot 'REPORT-BATCH-07.md'
New-Item -ItemType Directory -Path $runRoot -Force | Out-Null
New-Item -ItemType Directory -Path $artifactsRoot -Force | Out-Null
[System.IO.File]::WriteAllText($logPath, "OBSIDIAN NETWORK — Batch 07 closeout run $runId`r`nStarted: $($startedAt.ToString('o'))`r`nRepository: $RepoRoot`r`n`r`n", $utf8NoBom)

$finalRunner = Join-Path $RepoRoot 'scripts\Run-Final-Closeout.ps1'
$validationScript = Join-Path $RepoRoot 'scripts\RUN-VALIDATION.ps1'
$requiredFiles = @(
    $finalRunner,
    $validationScript,
    (Join-Path $RepoRoot 'scripts\security-entrypoint-audit.mjs'),
    (Join-Path $RepoRoot 'scripts\rpc-callsite-audit.mjs'),
    (Join-Path $RepoRoot 'scripts\security-definer-rpc-audit.mjs')
)
$missingFiles = @($requiredFiles | Where-Object { -not (Test-Path -LiteralPath $_ -PathType Leaf) })
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm -ErrorAction SilentlyContinue
$windowsPowerShell = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$preflightErrors = New-Object System.Collections.Generic.List[string]
if ($missingFiles.Count -gt 0) {
    foreach ($missing in $missingFiles) { $preflightErrors.Add("Missing required file: $missing") }
}
if ($null -eq $nodeCommand) { $preflightErrors.Add('Node.js was not found in PATH.') }
if ($null -eq $npmCommand) { $preflightErrors.Add('npm was not found in PATH.') }
if (-not (Test-Path -LiteralPath $windowsPowerShell -PathType Leaf)) {
    $preflightErrors.Add("Windows PowerShell 5.1 was not found: $windowsPowerShell")
}

$childExitCode = 9009
$invokeError = $null
$logContainsCompletion = $false
$productionPass = $false
$entrypointPass = $false
$rpcPass = $false
$definerPass = $false
$permissionStatus = 'NOT RUN'
$auditReportDir = $null
$auditReportPaths = @()

if ($preflightErrors.Count -eq 0) {
    Write-Host "`nOBSIDIAN NETWORK — Batch 07 closeout" -ForegroundColor Cyan
    Write-Host "Repository : $RepoRoot"
    Write-Host "Output     : $runRoot"
    Write-Host "Log        : $logPath"

    $previousLocation = Get-Location
    try {
        Set-Location -LiteralPath $RepoRoot
        $invokeArgs = @(
            '-NoLogo',
            '-NoProfile',
            '-ExecutionPolicy', 'Bypass',
            '-File', $finalRunner,
            '-OutputRoot', $artifactsRoot
        )

        # Capture every child output line to both the VS Code terminal and a durable log.
        & $windowsPowerShell @invokeArgs 2>&1 | ForEach-Object {
            $line = [string]$_
            [System.IO.File]::AppendAllText($logPath, $line + [Environment]::NewLine, $utf8NoBom)
            Write-Host $line
        }
        $childExitCode = $LASTEXITCODE
        if ($null -eq $childExitCode) { $childExitCode = 1 }
    } catch {
        $invokeError = $_.Exception.Message
        $childExitCode = 1
        [System.IO.File]::AppendAllText($logPath, "`r`nRUNNER EXCEPTION: $invokeError`r`n", $utf8NoBom)
        Write-Host "RUNNER EXCEPTION: $invokeError" -ForegroundColor Red
    } finally {
        Set-Location -LiteralPath $previousLocation.Path
    }
} else {
    foreach ($message in $preflightErrors) {
        [System.IO.File]::AppendAllText($logPath, "PREFLIGHT FAIL: $message`r`n", $utf8NoBom)
        Write-Host "PREFLIGHT FAIL: $message" -ForegroundColor Red
    }
    $childExitCode = 2
}

$logText = [System.IO.File]::ReadAllText($logPath)
$logContainsCompletion = $logText.Contains('AUTOMATED FINAL CLOSEOUT CHECKS COMPLETED.')
$validationPass = ($logContainsCompletion -or $logText.Contains('===== RUN: Public Production HTTP + browser acceptance (GET only) ====='))
$productionPass = $logText.Contains('PASS: Public Production HTTP + browser acceptance (GET only)')
$entrypointPass = $logText.Contains('PASS: Server Action / Route Handler source inventory')
$rpcPass = $logText.Contains('PASS: RPC caller / trust-boundary source inventory')
$definerPass = $logText.Contains('PASS: SECURITY DEFINER source / ACL-migration inventory')

if ($logText -match 'SKIP: permission matrix') {
    $permissionStatus = 'SKIP — dedicated E2E accounts/flags not fully configured; no Hosted Auth sign-in was attempted.'
} elseif ($logText.Contains('PASS: Authenticated permission matrix')) {
    $permissionStatus = 'PASS'
} elseif ($logText.Contains('Authenticated permission matrix')) {
    $permissionStatus = 'FAIL/UNKNOWN — see execution log.'
}

$reportDirs = @()
if (Test-Path -LiteralPath $artifactsRoot -PathType Container) {
    $reportDirs = @(Get-ChildItem -LiteralPath $artifactsRoot -Directory -Filter 'obsidian-final-closeout-reports-*' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)
}
if ($reportDirs.Count -gt 0) {
    $auditReportDir = $reportDirs[0].FullName
    $auditReportNames = @('security-entrypoint-audit.md', 'rpc-callsite-audit.md', 'security-definer-rpc-audit.md')
    foreach ($name in $auditReportNames) {
        $path = Join-Path $auditReportDir $name
        if ((Test-Path -LiteralPath $path -PathType Leaf) -and ((Get-Item -LiteralPath $path).Length -gt 0)) {
            $auditReportPaths += $path
        }
    }
}
$auditFilesComplete = ($auditReportPaths.Count -eq 3)
$allCoreStepsPass = ($childExitCode -eq 0 -and $logContainsCompletion -and $productionPass -and $entrypointPass -and $rpcPass -and $definerPass -and $auditFilesComplete)
$finishedAt = Get-Date
$duration = New-TimeSpan -Start $startedAt -End $finishedAt

$validationStatus = 'FAIL/INCOMPLETE'
if ($validationPass) {
    # Run-Final-Closeout.ps1 starts Production acceptance only after RUN-VALIDATION.ps1 exits 0.
    $validationStatus = 'PASS — final closeout passed its explicit RUN-VALIDATION.ps1 exit-code guard.'
}
$productionStatus = if ($productionPass) { 'PASS' } else { 'FAIL/NOT CONFIRMED' }
$entrypointFile = if ($auditReportDir) { Join-Path $auditReportDir 'security-entrypoint-audit.md' } else { '' }
$rpcFile = if ($auditReportDir) { Join-Path $auditReportDir 'rpc-callsite-audit.md' } else { '' }
$definerFile = if ($auditReportDir) { Join-Path $auditReportDir 'security-definer-rpc-audit.md' } else { '' }
$entrypointStatus = if ($entrypointPass -and ($auditReportPaths -contains $entrypointFile)) { 'PASS' } else { 'FAIL/NOT CONFIRMED' }
$rpcStatus = if ($rpcPass -and ($auditReportPaths -contains $rpcFile)) { 'PASS' } else { 'FAIL/NOT CONFIRMED' }
$definerStatus = if ($definerPass -and ($auditReportPaths -contains $definerFile)) { 'PASS' } else { 'FAIL/NOT CONFIRMED' }
$overallStatus = if ($allCoreStepsPass) { 'PASS — automated closeout checks completed' } else { 'FAIL / INCOMPLETE — inspect the log and failed evidence below' }
$auditReportDisplay = 'NOT CREATED'
if ($auditReportDir) { $auditReportDisplay = $auditReportDir }
$overallColor = 'Red'
if ($allCoreStepsPass) { $overallColor = 'Green' }

$reportLines = @(
    '# OBSIDIAN NETWORK — Batch 07 execution report',
    '',
    "- Run ID: ``$runId``",
    "- Started: $($startedAt.ToString('yyyy-MM-dd HH:mm:ss zzz'))",
    "- Finished: $($finishedAt.ToString('yyyy-MM-dd HH:mm:ss zzz'))",
    "- Duration: $([math]::Round($duration.TotalMinutes, 2)) minutes",
    "- Repository: ``$RepoRoot``",
    "- Runner exit code: ``$childExitCode``",
    "- Overall: **$overallStatus**",
    '',
    '## Automated checks',
    "| Check | Status |",
    "|---|---|",
    "| Full project validation (RUN-VALIDATION.ps1) | $validationStatus |",
    "| Production HTTP + public-browser GET acceptance | $productionStatus |",
    "| Server Action / Route Handler source inventory | $entrypointStatus |",
    "| RPC caller / trust-boundary source inventory | $rpcStatus |",
    "| SECURITY DEFINER source / ACL-migration inventory | $definerStatus |",
    "| Authenticated permission matrix | $permissionStatus |",
    '',
    '## Evidence files',
    "- Complete execution log: ``$logPath``",
    "- Static audit report folder: ``$auditReportDisplay``",
    "- Consolidated report: ``$reportPath``",
    ''
)
if ($invokeError) {
    $reportLines += @('## Runner exception', '', $invokeError, '')
}
if ($preflightErrors.Count -gt 0) {
    $reportLines += @('## Preflight failures', '')
    foreach ($message in $preflightErrors) { $reportLines += "- $message" }
    $reportLines += ''
}
if ($auditReportPaths.Count -gt 0) {
    $reportLines += '### Generated audit files'
    foreach ($path in $auditReportPaths) { $reportLines += "- ``$path``" }
    $reportLines += ''
}
$reportLines += @(
    '## Remaining operational gates — not executed by this runner',
    '',
    '- Targeted System Notifications isolation/mutation E2E: **NOT RUN**.',
    '- Invitation negative cases / provider rejection: **NOT RUN**.',
    '- Account Deletion destructive E2E: **NOT RUN**.',
    '- Authenticated CSP review across User/Admin routes: **NOT RUN** (public headers alone are not a full CSP audit).',
    '- Backup / restore drill: **NOT RUN**.',
    '- Field LCP / INP / CLS: **NOT MEASURED**.',
    '',
    'The runner does not create/delete Auth users, send invitations or notifications, apply migrations, change Supabase Hosted settings/data, export a database, or restore data.',
    '',
    '`SKIP`, `NOT RUN`, `FAIL/INCOMPLETE` and `NOT MEASURED` are not PASS.'
)
[System.IO.File]::WriteAllText($reportPath, ($reportLines -join [Environment]::NewLine) + [Environment]::NewLine, $utf8NoBom)

Write-Host "`n===== BATCH 07 RESULT =====" -ForegroundColor Cyan
Write-Host "Overall : $overallStatus" -ForegroundColor $overallColor
Write-Host "Report  : $reportPath"
Write-Host "Log     : $logPath"
if ($auditReportDir) { Write-Host "Audits  : $auditReportDir" }

if (-not $allCoreStepsPass) {
    throw "Batch 07 closeout did not pass. Read report: $reportPath. No PASS has been asserted for missing evidence."
}

Write-Host 'BATCH_07_AUTOMATED_CLOSEOUT=PASS' -ForegroundColor Green
Write-Host 'Remaining destructive/manual gates are explicitly NOT RUN in the report.' -ForegroundColor Yellow
