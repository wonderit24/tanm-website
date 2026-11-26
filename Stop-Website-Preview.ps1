$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $workspace '.preview\server.json'
if (-not (Test-Path -LiteralPath $pidFile)) { exit 0 }
try {
  $info = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
  $process = Get-Process -Id ([int]$info.Id) -ErrorAction Stop
  $actualPath = $process.Path
  $expectedPath = [System.IO.Path]::GetFullPath([string]$info.Executable)
  if ($actualPath -and [System.IO.Path]::GetFullPath($actualPath) -ieq $expectedPath -and $process.StartTime.ToString('o') -eq [string]$info.StartedAt) {
    Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
  }
} catch { }
Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
