[CmdletBinding()]
param(
    [string]$ProjectRef = 'bgmyndhwlkglqrvfunsx',
    [string]$OutputRoot = 'D:\Dowloads'
)
$ErrorActionPreference = 'Stop'

if ($ProjectRef -ne 'bgmyndhwlkglqrvfunsx') {
    throw "This export is pinned to Hosted project bgmyndhwlkglqrvfunsx; refusing '$ProjectRef'."
}
$projectRoot = Split-Path -Parent $PSScriptRoot
$projectRootFull = [System.IO.Path]::GetFullPath($projectRoot).TrimEnd('\') + '\'
Set-Location -LiteralPath $projectRoot

$cliInfo = Get-Command supabase -ErrorAction SilentlyContinue
$cli = if ($cliInfo) { $cliInfo.Source } else { $null }
if (-not $cli) {
    $candidate = Join-Path $projectRoot 'node_modules\.bin\supabase.cmd'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $cli = $candidate }
}
if (-not $cli) { throw 'Supabase CLI v3 is unavailable; no dump was run.' }
$version = (& $cli --version 2>&1 | Out-String).Trim()
if ($version -notmatch '^3\.') { throw "Expected Supabase CLI v3; found '$version'. No dump was run." }

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI is required by remote pg_dump. No Supabase Local stack will be started.'
}
& docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not running. No dump was run.' }

$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
if ($OutputRoot.TrimEnd('\').Equals($projectRoot.TrimEnd('\'), [System.StringComparison]::OrdinalIgnoreCase) -or
    $OutputRoot.StartsWith($projectRootFull, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Backup OutputRoot must be outside the repository. Use D:\Dowloads.'
}
New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
$stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$destination = Join-Path $OutputRoot "obsidian-hosted-db-export-$stamp"
New-Item -ItemType Directory -Path $destination -Force | Out-Null

$currentIdentity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $destination /inheritance:r /grant:r "${currentIdentity}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F' *> $null
if ($LASTEXITCODE -ne 0) {
    Remove-Item -LiteralPath $destination -Recurse -Force
    throw 'Could not restrict export-folder ACL. No database dump was run.'
}

function Invoke-RemoteDump([string[]]$Arguments, [string]$Label) {
    Write-Host "RUN: $Label" -ForegroundColor Cyan
    & $cli @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Label failed (exit code $LASTEXITCODE)." }
}

try {
    Invoke-RemoteDump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'roles.sql'),'--role-only') 'Remote custom roles export'
    Invoke-RemoteDump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'schema.sql')) 'Remote schema export'
    Invoke-RemoteDump @('db','dump',"--remote=$ProjectRef",'--file',(Join-Path $destination 'data.sql'),'--data-only','--use-copy') 'Remote application data export'

    foreach ($name in @('roles.sql','schema.sql','data.sql')) {
        $file = Join-Path $destination $name
        if (-not (Test-Path -LiteralPath $file -PathType Leaf) -or (Get-Item -LiteralPath $file).Length -le 0) {
            throw "Export file missing or empty: $name"
        }
    }
    $info = @(
        'OBSIDIAN NETWORK - Supabase Hosted logical export',
        "Project ref: $ProjectRef",
        "Created: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')",
        "Supabase CLI: $version",
        'Files: roles.sql, schema.sql, data.sql',
        'NOT a complete Supabase platform backup or verified restore point.',
        'Supabase CLI db dump excludes managed auth and storage schemas, Auth users/sessions/MFA/provider config, Storage metadata and Storage object binaries.',
        'Project secrets, Auth provider settings, Vercel variables and Edge Function code are separate.'
    ) -join [Environment]::NewLine
    [System.IO.File]::WriteAllText((Join-Path $destination 'BACKUP-INFO.txt'), $info, [System.Text.UTF8Encoding]::new($false))
    $hashes = @(Get-ChildItem -LiteralPath $destination -File | Sort-Object Name | ForEach-Object {
        $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $($_.Name)"
    })
    [System.IO.File]::WriteAllLines((Join-Path $destination 'SHA256SUMS.txt'), [string[]]$hashes, [System.Text.UTF8Encoding]::new($false))
    Write-Host "REMOTE LOGICAL EXPORT CREATED: $destination" -ForegroundColor Green
    Write-Host 'LIMIT: this export excludes managed Auth and Storage. Keep it restricted; never commit or upload it.' -ForegroundColor Yellow
} catch {
    if (Test-Path -LiteralPath $destination) { Remove-Item -LiteralPath $destination -Recurse -Force }
    throw
}
