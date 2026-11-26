<#
 Creates a compressed PostgreSQL backup in .\backups\ and keeps the newest N (default 14).
 Requires pg_dump on PATH (installed with PostgreSQL). Reads DATABASE_URL from the environment or .env.
 Schedule it (Task Scheduler / cron) to satisfy the Blueprint's "backups are automated" rule, and copy the
 files off the server. Test a restore at least once.
#>
param([int]$Keep = 14)
$ErrorActionPreference = 'Stop'
$url = $env:DATABASE_URL
if (-not $url -and (Test-Path .env)) {
  $line = Get-Content .env | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
  if ($line) { $url = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'") }
}
if (-not $url) { throw 'DATABASE_URL not found in the environment or .env' }
$u = [System.Uri]($url -replace '\?.*$', '')
$userInfo = $u.UserInfo.Split(':', 2)
$env:PGPASSWORD = [System.Uri]::UnescapeDataString($userInfo[1])
$db = $u.AbsolutePath.TrimStart('/')
New-Item -ItemType Directory -Force -Path backups | Out-Null
$file = Join-Path backups ("tanm-{0}.dump" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
& pg_dump -Fc -h $u.Host -p $(if ($u.Port -gt 0) { $u.Port } else { 5432 }) -U ([System.Uri]::UnescapeDataString($userInfo[0])) -f $file $db
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }
Remove-Item Env:PGPASSWORD
Get-ChildItem backups -Filter 'tanm-*.dump' | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep | Remove-Item -Force
Write-Host "Backup written: $file"
