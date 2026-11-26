<# 1) checks the installed state against the patch fingerprints, 2) runs the real project checks, 3) writes tanm-verify-report.txt (secrets redacted).
   Run from the repository root after following docs\INSTALLATION-GUIDE.md.  powershell -ExecutionPolicy Bypass -File <patch>\verify-tanm-v1.ps1 #>
$ErrorActionPreference = 'Continue'
$repo = (Get-Location).Path
$out = Join-Path $repo 'tanm-verify-report.txt'
$sb = New-Object System.Text.StringBuilder
$summary = New-Object System.Collections.Generic.List[string]
function Redact([string]$t) {
  $t = $t -replace '(?i)(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^\s''"`<>]+', '$1://[REDACTED]'
  $t = $t -replace '(?i)((?:secret|password|passwd|token|api[_-]?key|private[_-]?key)\w*\s*[:=]\s*)([''"]?)[^\s''"\r\n]{4,}', '$1$2[REDACTED]'
  $t = $t -replace 'sk_(test|live)_[A-Za-z0-9]+', 'sk_$1_[REDACTED]'
  return $t
}
function Check([string]$name, [string]$cmdline) {
  Write-Host ">> $name" -ForegroundColor Cyan
  $text = (cmd /c "$cmdline 2>&1" | Out-String); $code = $LASTEXITCODE
  $text = $text -replace '\x1b\[[0-9;]*[A-Za-z]', ''
  $lines = $text -split "`r?`n"; $keep = if ($code -eq 0) { 60 } else { 200 }
  if ($lines.Count -gt $keep) { $text = ($lines | Select-Object -Last $keep) -join "`n" }
  $status = if ($code -eq 0) { 'PASS' } else { 'FAIL' }
  $summary.Add(("{0,-5} {1}  (exit code {2})" -f $status, $name, $code))
  [void]$sb.AppendLine(""); [void]$sb.AppendLine("=== $name | $status | exit code $code ==="); [void]$sb.AppendLine((Redact $text))
}
$installer = '"' + (Join-Path $PSScriptRoot 'tools\tanm-installer.mjs') + '"'
Check 'Node version'              'node --version'
Check 'pnpm version'              'pnpm --version'
Check 'Patch installed correctly' "node $installer verify-install --repo `"$repo`""
Check 'Lockfile in sync'          'pnpm install --frozen-lockfile'
Check 'Prisma schema validates'   'pnpm exec prisma validate'
Check 'Prisma client generates'   'pnpm exec prisma generate'
Check 'API build'                 'pnpm --filter api build'
Check 'API unit tests'            'pnpm --filter api test'
Check 'API lint'                  'pnpm --filter api lint'
Check 'Web lint'                  'pnpm --filter web lint'
Check 'Web production build'      'pnpm --filter web build'
$header = "TANM V1 verification summary`r`n" + ($summary -join "`r`n") + "`r`n"
[System.IO.File]::WriteAllText($out, $header + $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Host ''
$summary | ForEach-Object { if ($_ -like 'PASS*') { Write-Host $_ -ForegroundColor Green } else { Write-Host $_ -ForegroundColor Red } }
Write-Host "Full report: $out"
