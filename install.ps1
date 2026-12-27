# Probact Suite (Beta) installer
# Copies bundled plugins into ~/.config/opencode/plugins with an automatic backup.
$ErrorActionPreference = "Stop"
$src = Join-Path $PSScriptRoot "plugins"
$dst = Join-Path $HOME ".config\opencode\plugins"
if (-not (Test-Path $src)) { throw "plugins folder not found next to this script: $src" }
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backup = Join-Path $dst "backup-before-probact-$stamp"
$didBackup = $false
$installed = @()
foreach ($d in Get-ChildItem $src -Directory) {
  $target = Join-Path $dst $d.Name
  if (Test-Path $target) {
    if (-not $didBackup) { New-Item -ItemType Directory -Force -Path $backup | Out-Null; $didBackup = $true }
    Copy-Item -Recurse -Force $target (Join-Path $backup $d.Name)
    Write-Host "backup: $($d.Name) -> $backup"
  }
  Copy-Item -Recurse -Force $d.FullName $target
  $installed += $d.Name
  Write-Host "installed: $($d.Name)"
}
$receiptDir = Join-Path $HOME ".config\opencode\self-improve"
New-Item -ItemType Directory -Force -Path $receiptDir | Out-Null
$receipt = Join-Path $receiptDir ".probact-install-receipt.json"
$receiptObj = [ordered]@{
  version = "0.10.0-beta"
  ts = (Get-Date).ToUniversalTime().ToString("o")
  plugins = @($installed)
  pluginCount = $installed.Count
  backup = $(if ($didBackup) { $backup } else { $null })
  licenseMode = "beta-free-year"
  pluginsDir = $dst
}
$receiptObj | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $receipt
Write-Host "Done. Restart OpenCode. Beta license is built-in (free 1 year). Check status with /probact"
Write-Host "PROBACT_INSTALL_OK plugins=$($installed.Count) receipt=$receipt"
