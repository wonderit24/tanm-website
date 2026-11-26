param([switch]$NoBrowser)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $MyInvocation.MyCommand.Path
$webRoot = Join-Path $workspace 'tanm-v1-patch-repaired\files\apps\web'
$nextCli = Join-Path $webRoot 'node_modules\next\dist\bin\next'
$runtime = Join-Path $workspace '.preview'
$pidFile = Join-Path $runtime 'server.json'
$stdout = Join-Path $runtime 'server.log'
$stderr = Join-Path $runtime 'server-error.log'
$url = 'http://127.0.0.1:3000'

function Show-PreviewError([string]$message) {
  try { (New-Object -ComObject WScript.Shell).Popup($message, 0, 'TANM Website Preview', 0x10) | Out-Null }
  catch { Write-Error $message }
}

try {
  New-Item -ItemType Directory -Path $runtime -Force | Out-Null

  # Reuse a working preview already listening on the expected local address.
  try {
    $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
    if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
      if (-not (Test-Path -LiteralPath $pidFile)) {
        $listener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($listener) {
          $process = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
          if ($process -and $process.Path -and ([System.IO.Path]::GetFileName($process.Path) -ieq 'node.exe')) {
            @{ Id = $process.Id; StartedAt = $process.StartTime.ToString('o'); Executable = $process.Path; Url = $url } | ConvertTo-Json | Set-Content -LiteralPath $pidFile -Encoding UTF8
          }
        }
      }
      if (-not $NoBrowser) { Start-Process $url }
      exit 0
    }
  } catch { }

  $node = Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not $node) { throw 'Node.js is required. Install the current Node.js LTS version, then double-click this launcher again.' }
  if (-not (Test-Path -LiteralPath $webRoot)) { throw "Website source folder is missing:`n$webRoot" }

  if (-not (Test-Path -LiteralPath $nextCli)) {
    $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npm) { throw 'npm was not found. Reinstall Node.js with npm included, then try again.' }
    $installOut = Join-Path $runtime 'install.log'
    $installErr = Join-Path $runtime 'install-error.log'
    $installer = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c',('""{0}" install --no-audit --no-fund"' -f $npm.Source)) -WorkingDirectory $webRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $installOut -RedirectStandardError $installErr
    if (-not $installer.WaitForExit(600000)) { Stop-Process -Id $installer.Id -Force -ErrorAction SilentlyContinue; throw "Dependency installation timed out. See:`n$installErr" }
    if ($installer.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $nextCli)) { throw "Website dependency installation failed. See:`n$installErr" }
  }

  $server = Start-Process -FilePath $node.Source -ArgumentList @(('"{0}"' -f $nextCli), 'dev', '--hostname', '127.0.0.1') -WorkingDirectory $webRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  @{ Id = $server.Id; StartedAt = $server.StartTime.ToString('o'); Executable = $node.Source; Url = $url } | ConvertTo-Json | Set-Content -LiteralPath $pidFile -Encoding UTF8

  $ready = $false
  for ($attempt = 0; $attempt -lt 90; $attempt++) {
    Start-Sleep -Milliseconds 500
    if ($server.HasExited) { break }
    try {
      $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) { $ready = $true; break }
    } catch { }
  }
  if (-not $ready) { throw "Preview did not become ready. See:`n$stderr`n$stdout" }
  if (-not $NoBrowser) { Start-Process $url }
} catch {
  Show-PreviewError $_.Exception.Message
}
