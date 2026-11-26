<# Applies the TANM V1 patch. Thin wrapper: the work is done (and tested) in tools\tanm-installer.mjs.
   Run from the repository root:  powershell -ExecutionPolicy Bypass -File <patch>\apply-tanm-v1.ps1 [-DryRun] [-Force] #>
param([switch]$DryRun, [switch]$Force)
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is required (it is already required by this project).' }
$a = @('apply', '--repo', (Get-Location).Path)
if ($DryRun) { $a += '--dry-run' }
if ($Force) { $a += '--force' }
& node (Join-Path $PSScriptRoot 'tools\tanm-installer.mjs') @a
exit $LASTEXITCODE
