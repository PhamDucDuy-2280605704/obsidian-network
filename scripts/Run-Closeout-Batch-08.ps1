[CmdletBinding()]
param(
    [string]$RepoRoot = 'D:\Works\Projects\obsidian-network',
    [string]$OutputRoot = 'D:\Dowloads'
)

Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
$RepoRoot = [System.IO.Path]::GetFullPath($RepoRoot)
$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
if (-not (Test-Path -LiteralPath $RepoRoot -PathType Container)) { throw "Repository not found: $RepoRoot" }
if (-not (Test-Path -LiteralPath $OutputRoot -PathType Container)) { New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null }

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$runId = [guid]::NewGuid().ToString('N').Substring(0, 8)
$runRoot = Join-Path $OutputRoot "obsidian-closeout-batch-08-$stamp-$runId"
$artifactsRoot = Join-Path $runRoot 'artifacts'
$logPath = Join-Path $runRoot 'run-closeout-batch-08.log'
$reportPath = Join-Path $runRoot 'FINAL-CLOSEOUT-REPORT.md'
New-Item -ItemType Directory -Path $artifactsRoot -Force | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($logPath, "OBSIDIAN NETWORK — Batch 08\r\nStarted: $((Get-Date).ToString('o'))\r\nRepository: $RepoRoot\r\n", $utf8)

function Write-RunLine([string]$Line) {
    [System.IO.File]::AppendAllText($logPath, $Line + [Environment]::NewLine, $utf8)
    Write-Host $Line
}

function Invoke-Captured([string]$Label, [string]$Executable, [string[]]$Arguments) {
    Write-RunLine "`n===== RUN: $Label ====="
    Write-RunLine "PROCESS START: $Executable"
    $code = 1
    try {
        # Stream each child-process line immediately to both the console and the run log.
        # Do not buffer the complete validation/browser run in an in-memory array.
        & $Executable @Arguments 2>&1 | ForEach-Object {
            Write-RunLine ([string]$_)
        }
        $nativeExitCode = $LASTEXITCODE
        if ($null -ne $nativeExitCode) { $code = [int]$nativeExitCode }
    } catch {
        Write-RunLine ("PROCESS ERROR [$Label]: " + $_.Exception.Message)
        $code = 1
    }
    Write-RunLine "EXIT CODE [$Label]: $code"
    return [int]$code
}

$windowsPowerShell = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$node = if ($nodeCommand) { $nodeCommand.Source } else { $null }
$finalRunner = Join-Path $RepoRoot 'scripts\Run-Final-Closeout.ps1'
$vitalsScript = Join-Path $RepoRoot 'scripts\public-web-vitals-lab.mjs'
$smtpScript = Join-Path $RepoRoot 'scripts\test-workspace-invitation-smtp.mjs'
$vitalsPath = Join-Path $runRoot 'PUBLIC-WEB-VITALS-LAB.json'
$finalExit = 1
$smtpStatus = 'NOT RUN — runner preflight did not complete; no email was sent.'
$vitalsExit = 1
$vitalsStatus = 'NOT MEASURED — runner preflight did not complete.'

$preflightErrors = @()
if (-not (Test-Path -LiteralPath $windowsPowerShell -PathType Leaf)) { $preflightErrors += 'Windows PowerShell 5.1 is missing.' }
if (-not $node) { $preflightErrors += 'Node.js was not found in PATH.' }
if (-not (Test-Path -LiteralPath $finalRunner -PathType Leaf)) { $preflightErrors += "Missing existing final runner: $finalRunner" }
if (-not (Test-Path -LiteralPath $vitalsScript -PathType Leaf)) { $preflightErrors += "Missing Web Vitals lab script: $vitalsScript" }

if ($preflightErrors.Count -gt 0) {
    foreach ($problem in $preflightErrors) { Write-RunLine "FAIL PREFLIGHT: $problem" }
} else {
    $previousLocation = Get-Location
    try {
        Set-Location -LiteralPath $RepoRoot
        $finalArgs = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $finalRunner, '-OutputRoot', $artifactsRoot)
        $finalExit = Invoke-Captured 'Full validation, Production GET/browser acceptance, source audits and permission matrix' $windowsPowerShell $finalArgs

        $smtpStatus = 'SKIP — SMTP configuration is incomplete or absent; no email was sent.'
        $envPath = Join-Path $RepoRoot '.env.local'
        if ((Test-Path -LiteralPath $envPath -PathType Leaf) -and (Test-Path -LiteralPath $smtpScript -PathType Leaf)) {
            $envText = [System.IO.File]::ReadAllText($envPath)
            $smtpKeys = @('OBSIDIAN_AUTH_SMTP_HOST', 'OBSIDIAN_AUTH_SMTP_USER', 'OBSIDIAN_AUTH_SMTP_PASS', 'OBSIDIAN_AUTH_SMTP_FROM')
            $complete = $true
            foreach ($key in $smtpKeys) {
                $match = [regex]::Match($envText, '(?m)^\s*' + [regex]::Escape($key) + '\s*=\s*(.*?)\s*$')
                if (-not $match.Success) { $complete = $false; break }
                $value = $match.Groups[1].Value.Trim().Trim('"').Trim("'")
                if ([string]::IsNullOrWhiteSpace($value)) { $complete = $false; break }
            }
            if ($complete) {
                $smtpExit = Invoke-Captured 'Workspace Invitation SMTP TLS/auth verify-only (no email sent)' $node @('--env-file=.env.local', $smtpScript, '--verify')
                if ($smtpExit -eq 0) { $smtpStatus = 'PASS — SMTP TLS and authentication verified; no email sent.' }
                else { $smtpStatus = "FAIL — SMTP verify-only returned exit code $smtpExit." }
            } else {
                Write-RunLine 'SKIP: SMTP verify-only; one or more required SMTP settings are absent. No email sent.'
            }
        } else {
            Write-RunLine 'SKIP: SMTP verify-only; .env.local or the SMTP diagnostic script is absent. No email sent.'
        }

        $vitalsExit = Invoke-Captured 'Public Web Vitals lab sample (GET pages + non-submitting input probe)' $node @($vitalsScript, '--output', $vitalsPath)
        $vitalsStatus = 'NOT MEASURED — lab probe failed or did not create its JSON report.'
        if ($vitalsExit -eq 0 -and (Test-Path -LiteralPath $vitalsPath -PathType Leaf)) {
            try {
                $vitalsData = Get-Content -LiteralPath $vitalsPath -Raw | ConvertFrom-Json
                if ([int]$vitalsData.summary.totalSamples -eq 6 -and [int]$vitalsData.summary.samplesWithLcp -gt 0) {
                    $vitalsStatus = 'MEASURED (LAB ONLY) — six public lab samples, at least one LCP entry; not field LCP/INP/CLS.'
                } else {
                    $vitalsStatus = 'PARTIAL — browser samples ran, but six complete LCP samples were not captured.'
                }
            } catch { $vitalsStatus = 'INVALID REPORT — lab JSON could not be parsed.' }
        }
    } catch {
        Write-RunLine ("FAIL BATCH RUNNER: " + $_.Exception.Message)
        $finalExit = 1
    } finally {
        Set-Location -LiteralPath $previousLocation.Path
    }
}

$logText = [System.IO.File]::ReadAllText($logPath)
$rpcStatus = 'NOT CONFIRMED'
$rpcUncalledStatus = 'NOT CONFIRMED'
$rpcSummary = $null
$rpcMatch = [regex]::Match($logText, 'RPC callsite summary:\s*(\{[^\r\n]+\})')
if ($rpcMatch.Success) {
    try {
        $rpcSummary = $rpcMatch.Groups[1].Value | ConvertFrom-Json
        if ([int]$rpcSummary.clientCallsites -eq 0 -and [int]$rpcSummary.dynamicCallsites -eq 0) {
            $rpcStatus = 'PASS — no client-component or dynamic .rpc() callsites remain.'
        } else {
            $rpcStatus = "REVIEW REQUIRED — client=$($rpcSummary.clientCallsites), dynamic=$($rpcSummary.dynamicCallsites)."
        }
        if ([int]$rpcSummary.callableWithoutSourceCaller -eq 0) {
            $rpcUncalledStatus = 'PASS — no authenticated-callable function is missing a source callsite.'
        } else {
            $rpcUncalledStatus = "REVIEW REQUIRED — $($rpcSummary.callableWithoutSourceCaller) public SECURITY DEFINER functions are EXECUTE-callable by authenticated but have no matching literal .rpc() call in src/. Inspect the generated audit; no grants were revoked."
        }
    } catch {
        $rpcStatus = 'REVIEW REQUIRED — could not parse RPC summary.'
        $rpcUncalledStatus = 'REVIEW REQUIRED — could not parse callable-without-caller summary.'
    }
}

$rpcReportPath = $null
$rpcUncalledDetails = @()
$rpcReportFiles = @(Get-ChildItem -LiteralPath $artifactsRoot -Recurse -File -Filter 'rpc-callsite-audit.md' -ErrorAction SilentlyContinue)
if ($rpcReportFiles.Count -gt 0) {
    $rpcReportPath = $rpcReportFiles[0].FullName
    $rpcReportText = [System.IO.File]::ReadAllText($rpcReportPath)
    $rpcUncalledDetails = @([regex]::Matches($rpcReportText, '(?m)^- \*\*Chưa thấy caller trong src/:\*\*.*$') | ForEach-Object { $_.Value })
}

$permissionStatus = 'NOT RUN / NOT CONFIRMED'
if ($logText.Contains('PASS: Authenticated permission matrix')) {
    $permissionStatus = 'PASS — authenticated role/portal matrix completed.'
} elseif ($logText -match 'SKIP: permission matrix') {
    $permissionStatus = 'SKIP — dedicated test credentials/explicit flags not available; no Hosted Auth sign-in attempted.'
}

$cspStatus = 'NOT RUN — authenticated CSP observer did not return a summary.'
$cspMatch = [regex]::Match($logText, 'AUTHENTICATED_CSP_SUMMARY:\s*(\{[^\r\n]+\})')
if ($cspMatch.Success) {
    try {
        $csp = $cspMatch.Groups[1].Value | ConvertFrom-Json
        if ([int]$csp.authenticatedPages -le 0) {
            $cspStatus = 'NOT RUN — no authenticated pages were sampled.'
        } elseif ([int]$csp.violations -eq 0) {
            $cspStatus = "MEASURED — zero Report-Only events across $($csp.authenticatedPages) authenticated pages sampled; manual policy review is still required."
        } else {
            $cspStatus = "REVIEW REQUIRED — $($csp.violations) Report-Only events across $($csp.authenticatedPages) authenticated pages."
        }
    } catch { $cspStatus = 'REVIEW REQUIRED — CSP summary was not parseable.' }
}

$permissionSql = Join-Path $RepoRoot 'supabase\tests\workspace_invitations.test.sql'
$deletionSqlA = Join-Path $RepoRoot 'supabase\tests\account_deletion_atomic_claim.test.sql'
$deletionSqlB = Join-Path $RepoRoot 'supabase\tests\account_deletion_finalization.test.sql'
$inviteCoverage = if ((Test-Path -LiteralPath $permissionSql -PathType Leaf) -and $logText.Contains('ALL VALIDATION STEPS PASSED')) { 'SOURCE/Pgtap test cases are present and the source suite passed; SQL runtime cases were not executed.' } else { 'SOURCE coverage not confirmed; inspect validation output.' }
$deletionCoverage = if ((Test-Path -LiteralPath $deletionSqlA -PathType Leaf) -and (Test-Path -LiteralPath $deletionSqlB -PathType Leaf)) { 'Atomic-claim/finalization SQL fixtures are present; destructive Hosted Auth deletion E2E was intentionally not run.' } else { 'Deletion SQL fixture presence not confirmed.' }

$report = @(
    '# OBSIDIAN NETWORK — Batch 08 final closeout',
    '',
    "- Run: ``$runId``",
    "- Finished: $((Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz'))",
    "- Repository: ``$RepoRoot``",
    "- Main runner exit code: ``$finalExit``",
    "- SMTP verify-only: **$smtpStatus**",
    "- Web Vitals: **$vitalsStatus**",
    '',
    '## Automated evidence',
    '| Area | Result |',
    '|---|---|',
    "| Full local validation + Production GET/browser + source audits | $(if ($finalExit -eq 0) { 'PASS' } else { 'FAIL' }) |",
    "| RPC client/dynamic callsites | $rpcStatus |",
    "| Authenticated-callable RPCs without source caller | $rpcUncalledStatus |",
    "| Authenticated Permission E2E | $permissionStatus |",
    "| Authenticated CSP Report-Only sampling | $cspStatus |",
    "| Workspace Invitation SMTP | $smtpStatus |",
    "| Public Web Vitals | $vitalsStatus |",
    '',
    '## RPC functions requiring individual disposition',
    '',
    $rpcUncalledStatus,
    '',
    '## Supabase Hosted — live read-only snapshot (30/12/2026)',
    '',
    '- Advisor snapshot: 31 authenticated-callable SECURITY DEFINER warnings, 6 RLS-enabled/no-policy informational findings, 6 unused-index informational findings, 1 Leaked Password Protection disabled warning; Health category had no findings in the previously reviewed snapshot.',
    '- A read-only catalog query in this review confirmed all 31 authenticated-callable public SECURITY DEFINER functions had an empty search_path and `anon` could not execute them. The Advisor warns about EXECUTE availability; it does not by itself prove a role/recipient authorization bypass. No blanket grant changes were made.',
    '- The six no-policy findings concern server-managed tables; the reviewed table grant inventory found no direct browser-role INSERT/UPDATE/DELETE grants. Do not add generic policies solely to clear the notice.',
    '- The two earlier missing-source matches were `admin_archive_workspace(uuid)` and `admin_restore_workspace(uuid)`, called through one dynamic expression. Batch 08 makes each call literal; database grants remain unchanged.',
    ''
)
if ($rpcUncalledDetails.Count -gt 0) { $report += @('### Functions listed by the source audit', '') + $rpcUncalledDetails + @('') }
$report += @(
    '## Operational gates that remain open',
    '',
    '- Targeted System Notifications (User A versus User B): **STATIC COVERAGE ONLY / RUNTIME E2E NOT RUN**. The test needs a dedicated target User and mutating create/read/delete/audit actions; no real users were touched.',
    "- Workspace Invitation negative cases: **$inviteCoverage**. Actual invitation create/resend/revoke and SQL integration execution were not performed against Hosted; SMTP verify-only never sends mail.",
    "- Account Deletion: **$deletionCoverage**. A real confirmation permanently deletes the disposable Auth identity; no deletion was triggered.",
    '- Backup / Restore: **NOT RUN**. The last verified Supabase organization plan was Free; the repository dump script requires Docker-based pg_dump and does not include managed Auth or Storage object binaries. No separate recovery target or complete platform backup is available in this run.',
    '- Field Core Web Vitals: **NOT MEASURED**. The attached JSON is a controlled lab sample only; its Event Timing maximum is not a field INP measurement.',
    '',
    '## Files',
    "- Full run log: ``$logPath``",
    "- This report: ``$reportPath``",
    "- Vitals lab JSON: ``$vitalsPath``",
    "- Artifact directory: ``$artifactsRoot``",
    '',
    '## Safety boundary',
    '',
    'No Supabase Hosted schema/data/settings, Vercel settings/deployment, Auth identities created/deleted, invitation records, system notifications or Workspace business records were changed. If opted-in Permission E2E ran, it only signed in/out the dedicated accounts and created temporary Auth sessions/login activity. SMTP was verify-only; no email was sent.',
    '',
    '`PASS` applies only to the named automated check. `SKIP`, `NOT RUN`, `MEASURED (LAB ONLY)` and `REVIEW REQUIRED` are not full operational sign-off.'
)
[System.IO.File]::WriteAllText($reportPath, ($report -join [Environment]::NewLine) + [Environment]::NewLine, $utf8)

Write-Host "`n===== BATCH 08 RESULT =====" -ForegroundColor Cyan
Write-Host "Report : $reportPath"
Write-Host "Log    : $logPath"
Write-Host "RPC    : $rpcStatus"
Write-Host "RPC ACL: $rpcUncalledStatus"
if ($rpcUncalledDetails.Count -gt 0) { foreach ($detail in $rpcUncalledDetails) { Write-Host $detail -ForegroundColor Yellow } }
Write-Host "CSP    : $cspStatus"
Write-Host "SMTP   : $smtpStatus"
Write-Host "Vitals : $vitalsStatus"
Write-Host 'BATCH_08_REPORT_CREATED=YES' -ForegroundColor Green
$rpcGateFailed = ($null -eq $rpcSummary) -or
    ([int]$rpcSummary.clientCallsites -gt 0) -or
    ([int]$rpcSummary.dynamicCallsites -gt 0) -or
    ([int]$rpcSummary.callableWithoutSourceCaller -gt 0)
$permissionGateFailed = -not $permissionStatus.StartsWith('PASS')
$cspGateFailed = -not $cspStatus.StartsWith('MEASURED')
$vitalsGateFailed = ($vitalsExit -ne 0) -or (-not $vitalsStatus.StartsWith('MEASURED'))
if ($finalExit -ne 0 -or $rpcGateFailed -or $permissionGateFailed -or $cspGateFailed -or $vitalsGateFailed -or $smtpStatus.StartsWith('FAIL')) {
    Write-Host 'BATCH_08_AUTOMATION=FAIL_OR_REVIEW_REQUIRED' -ForegroundColor Red
    exit 1
}
Write-Host 'BATCH_08_AUTOMATED_CHECKS=PASS_WITH_OPERATIONAL_GATES_OPEN' -ForegroundColor Green
exit 0
