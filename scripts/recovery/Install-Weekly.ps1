# AEA-BK-03 GOV-01/05/09/10/11. Run from a verified, permanent private installation.
$ErrorActionPreference='Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') {throw 'Use Windows PowerShell 5.1.'}
$private='E:\Anjuman-Recovery'
if (!(Test-Path -LiteralPath "$private\settings.json")) {throw 'Private settings required first. See README.md.'}
if ($PSScriptRoot -ne (Join-Path $private 'kit')) {throw 'Use the protected folder E:\Anjuman-Recovery\kit.'}
if ((Get-TimeZone).Id -ne 'Pakistan Standard Time') {throw 'Check Pakistan time zone.'}
. "$PSScriptRoot\Tools.ps1"
Initialize-AeaRecoveryLocation
Initialize-AeaRecoveryTools
if (([version](& node.exe -p 'process.versions.node')) -lt [version]'22.18.0') { throw 'Node 22.18+ required' }
$settings=Get-Content -LiteralPath "$private\settings.json" -Raw | ConvertFrom-Json
if ($settings.recipient -cmatch '^age1pq1') {
  Get-Command age-keygen.exe -CommandType Application -ErrorAction Stop | Out-Null
  $env:AEA_REQUIRE_NATIVE_AGE_TEST='1'
}
if ((Test-Path 'HKCU:\Software\Classes\aeabackup') -or (Get-ScheduledTask -TaskName 'AEA-Weekly-Backup' -ErrorAction SilentlyContinue)) {throw 'Review existing task or handler first.'}
Push-Location -LiteralPath $PSScriptRoot
try {
  & npm.cmd ci --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) {throw 'Dependency install failed'}
  & node.exe --test test.mjs status.test.mjs
  if ($LASTEXITCODE -ne 0) {throw 'Synthetic tests failed'}
  if ((Read-Host 'After verifying access, offline recovery keys and approval for this export, type BACKUP') -cne 'BACKUP') {return}
  & node.exe backup.mjs
  if ($LASTEXITCODE -ne 0) {throw 'First backup failed. No task registered.'}
  $out=(Get-Content -LiteralPath "$private\settings.json" -Raw | ConvertFrom-Json).destination
  $receipt=Get-ChildItem -LiteralPath $out -File -Filter '*-pre-update.tar.age.json' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
  if (!$receipt) {throw 'Missing receipt'}
  $archive=$receipt.FullName -replace '\.json$',''
  & node.exe verify.mjs $archive
  if ($LASTEXITCODE -ne 0) {throw 'Archive receipt check failed'}
  Write-Host "Verify the isolated restore of $archive using README.md before continuing."
  if ((Read-Host 'Only after the restore was independently verified, type RESTORED') -cne 'RESTORED') {return}
  & "$PSScriptRoot\windows.ps1" -Mode Install
  Get-ScheduledTaskInfo -TaskName 'AEA-Weekly-Backup' | Select-Object TaskName, NextRunTime
} finally {Pop-Location}
