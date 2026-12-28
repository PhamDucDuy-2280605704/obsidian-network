[CmdletBinding()]
param(
    [string]$ProjectRef = 'bgmyndhwlkglqrvfunsx',
    [string]$OutputRoot = 'D:\Dowloads'
)
$ErrorActionPreference = 'Stop'

if ($ProjectRef -ne 'bgmyndhwlkglqrvfunsx') {
    throw "This export script is pinned to reviewed Hosted project bgmyndhwlkglqrvfunsx. Refusing target '$ProjectRef'."
}
$projectRoot = Split-Path -Parent $PSScriptRoot
$projectRootFull = [System.IO.Path]::GetFullPath($projectRoot).TrimEnd('\') + '\'
Set-Location -LiteralPath $projectRoot

$supabaseCommandInfo = Get-Command supabase -ErrorAction SilentlyContinue
$supabaseCommand = if ($supabaseCommandInfo) { $supabaseCommandInfo.Source } else { $null }
if (-not $supabaseCommand) {
    $localCli = Join-Path $projectRoot 'node_modules\.bin\supabase.cmd'
    if (Test-Path -LiteralPath $localCli -PathType Leaf) { $supabaseCommand = $localCli }
}
if (-not $supabaseCommand) {
    throw 'Supabase CLI v3 is not installed or available in this project. No Hosted command was run.'
}
$version = (& $supabaseCommand --version 2>&1 | Out-String).Trim()
if ($version -notmatch '^3\.') {
    throw "This script uses Supabase CLI v3 --remote syntax. Detected '$version'. Install/use the project-pinned Supabase CLI v3; no dump was run."
}

# The CLI runs pg_dump in a short-lived container. This requires Docker Desktop,
# but does NOT start a local Supabase stack or use Supabase Local.
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI is required by supabase db dump. No local Supabase stack will be started.'
}
& docker info *> $null
if ($LASTEXITCODE -ne 0) {
    throw 'Docker Desktop is not running. Start Docker Desktop before using the remote dump command.'
}

$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
$outputRootComparable = $OutputRoot.TrimEnd('\')
$projectRootComparable = $projectRoot.TrimEnd('\')
if ($outputRootComparable.Equals($projectRootComparable, [System.StringComparison]::OrdinalIgnoreCase) -or
    $OutputRoot.StartsWith($projectRootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Backup OutputRoot must be outside the repository. Use D:\Dowloads or another restricted folder.'
}
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
$stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$destination = Join-Path $OutputRoot "obsidian-hosted-db-export-$stamp"
New-Item -ItemType Directory -Path $destination -Force | Out-Null

# The application data export can contain confidential workspace/application data.
# It excludes managed Auth user/session data and Storage objects. Restrict access
# before any dump is written; never commit or upload the export.
$currentIdentity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $destination /inheritance:r /grant:r "${currentIdentity}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F' *> $null
if ($LASTEXITCODE -ne 0) {
    Remove-Item -LiteralPath $destination -Recurse -Force
    throw 'Could not restrict backup folder permissions with icacls. No database dump was run.'
}

function Invoke-Dump([string[]]$Arguments, [string]$Label) {
    Write-Host "RUN: $Label" -ForegroundColor Cyan
    & $supabaseCommand @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Label failed (exit code $LASTEXITCODE)." }
}

try {
    # CLI v3 accepts --remote=<project-ref>; no local project link or local DB is used.
    Invoke-Dump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'roles.sql'),'--role-only') 'Remote custom-role and privilege export'
    Invoke-Dump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'schema.sql')) 'Remote application schema export'
    Invoke-Dump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'data.sql'),'--data-only','--use-copy') 'Remote application and supported data export'
    $expectedFiles = @('roles.sql','schema.sql','data.sql')
    foreach ($name in $expectedFiles) {
        $path = Join-Path $destination $name
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Backup output is missing: $name" }
        if ((Get-Item -LiteralPath $path).Length -le 0) { throw "Backup output is empty: $name" }
    }

    $info = @(
        'OBSIDIAN NETWORK — Supabase Hosted logical export',
        "Project ref: $ProjectRef",
        "Created: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')",
        "Supabase CLI: $version",
        'Files: roles.sql, schema.sql, data.sql',
        'This export covers application schemas/data and custom role definitions only; it is NOT a complete Supabase platform backup or a verified restore point.',
        'Supabase CLI db dump excludes managed schemas such as auth and storage. Auth users/sessions/configuration and Storage metadata/object binaries are NOT included in these files.',
        'Project secrets, Auth provider settings, Vercel variables and Edge Function code are separate.'
    ) -join [Environment]::NewLine
    [System.IO.File]::WriteAllText((Join-Path $destination 'BACKUP-INFO.txt'), $info, [System.Text.UTF8Encoding]::new($false))

    $hashLines = @(
        Get-ChildItem -LiteralPath $destination -File | Where-Object Name -ne 'SHA256SUMS.txt' | Sort-Object Name |
            ForEach-Object {
                $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
                "$hash  $($_.Name)"
            }
    )
    [System.IO.File]::WriteAllLines((Join-Path $destination 'SHA256SUMS.txt'), [string[]]$hashLines, [System.Text.UTF8Encoding]::new($false))

    Write-Host "REMOTE LOGICAL EXPORT CREATED: $destination" -ForegroundColor Green
    Write-Host 'SECURITY: data.sql may contain private application data. Keep this folder restricted and do not commit/upload it.' -ForegroundColor Yellow
    Write-Host 'LIMIT: Supabase-managed auth/storage schemas, Auth users/sessions, Storage metadata/object binaries and project/provider secrets are NOT included.' -ForegroundColor Yellow
    Write-Host 'NEXT: perform a restore only into a separately provisioned recovery target with a documented, version-compatible restore procedure.' -ForegroundColor Yellow
}
catch {
    Write-Host "BACKUP EXPORT FAILED: $($_.Exception.Message)" -ForegroundColor Red
    if (Test-Path -LiteralPath $destination) {
        Remove-Item -LiteralPath $destination -Recurse -Force
        Write-Host 'Removed incomplete sensitive export files.' -ForegroundColor Yellow
    }
    throw
}
