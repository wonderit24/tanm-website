<# Undoes the patch using a backup folder created by apply.  .\rollback-tanm-v1.ps1 -Backup .tanm-backup-YYYYMMDD-HHMMSS [-DryRun] #>
param([Parameter(Mandatory = $true)][string]$Backup, [switch]$DryRun)
$ErrorActionPreference = 'Stop'
$a = @('rollback', '--repo', (Get-Location).Path, '--backup', $Backup)
if ($DryRun) { $a += '--dry-run' }
& node (Join-Path $PSScriptRoot 'tools\tanm-installer.mjs') @a
exit $LASTEXITCODE
