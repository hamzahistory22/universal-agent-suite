$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'plugins'
$dst = Join-Path $HOME '.config\opencode\plugins'
if (-not (Test-Path $src)) { throw "plugins folder not found: $src" }
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = Join-Path $dst "backup-before-probact-$stamp"
$didBackup = $false
$installed = @()
$skipped = @()
# Respect config.json (repo root): a plugin set to false is NOT copied.
# probact-guard always installs (it shows activation help). Missing/corrupt config = install all.
$cfgPath = Join-Path $PSScriptRoot 'config.json'
$disabled = @()
$cfgFound = Test-Path $cfgPath
if ($cfgFound) {
  try {
    $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
    if ($cfg.plugins) {
      foreach ($prop in $cfg.plugins.PSObject.Properties) {
        if ($false -eq $prop.Value -and $prop.Name -ne 'probact-guard') { $disabled += $prop.Name }
      }
    }
  } catch {
    Write-Warning "config.json could not be parsed ($($_.Exception.Message)) - installing ALL plugins (default)."
    $disabled = @()
  }
}
foreach ($dir in (Get-ChildItem $src -Directory)) {
  $name = $dir.Name
  if ($disabled -contains $name) { $skipped += $name; Write-Host "skipped (disabled in config.json): $name"; continue }
  $target = Join-Path $dst $name
  if (Test-Path $target) {
    if (-not $didBackup) { New-Item -ItemType Directory -Force -Path $backup | Out-Null; $didBackup = $true }
    Copy-Item -Recurse -Force $target $backup
    Write-Host "backup: $name -> $backup"
    Remove-Item -Recurse -Force $target
  }
  Copy-Item -Recurse -Force $dir.FullName $target
  $installed += $name
  Write-Host "installed: $name"
}
$receiptDir = Join-Path $HOME '.config\opencode\self-improve'
New-Item -ItemType Directory -Force -Path $receiptDir | Out-Null
$receipt = Join-Path $receiptDir '.probact-install-receipt.json'
# Stamp the effective config next to the receipt so smart-orchestrator can read it after restart.
$cfgDest = $null
if ($cfgFound) { $cfgDest = Join-Path $receiptDir 'probact-suite-config.json'; Copy-Item -Force $cfgPath $cfgDest }
# Copy the manifest so plugin-router can classify tasks after restart.
$manifestSrc = Join-Path $PSScriptRoot 'manifest.json'
$manifestDest = $null
if (Test-Path $manifestSrc) { $manifestDest = Join-Path $receiptDir 'probact-manifest.json'; Copy-Item -Force $manifestSrc $manifestDest }
$receiptObj = [ordered]@{
  version = '0.12.0-beta'
  ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  plugins = @($installed)
  pluginCount = $installed.Count
  skipped = @($skipped)
  backup = $(if ($didBackup) { $backup } else { $null })
  licenseMode = 'beta-free-year'
  pluginsDir = $dst
  configFound = $cfgFound
  configDest = $cfgDest
  manifestDest = $manifestDest
  enabled = @($installed)
  disabled = @($disabled)
}
$receiptObj | ConvertTo-Json -Depth 4 | Set-Content -Path $receipt -Encoding UTF8
Write-Host 'Done. Restart OpenCode. Beta license is built-in (free 1 year). Check status with /probact or /router'
Write-Host "PROBACT_INSTALL_OK plugins=$($installed.Count) receipt=$receipt"
