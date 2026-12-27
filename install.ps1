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
foreach ($d in Get-ChildItem $src -Directory) {
  $target = Join-Path $dst $d.Name
  if (Test-Path $target) {
    if (-not $didBackup) { New-Item -ItemType Directory -Force -Path $backup | Out-Null; $didBackup = $true }
    Copy-Item -Recurse -Force $target (Join-Path $backup $d.Name)
    Write-Host "backup: $($d.Name) -> $backup"
  }
  Copy-Item -Recurse -Force $d.FullName $target
  Write-Host "installed: $($d.Name)"
}
Write-Host "Done. Restart OpenCode. Beta license is built-in (free 1 year). Check status with /probact"
