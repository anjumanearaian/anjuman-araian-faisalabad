# AEA-BK-03 GOV-01/05/09/10/11. Source preservation only, no credential collection.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'Offline'
$destination = 'E:\Anjuman-Backup\Source'
$names = @('Anjuman-Source.bundle','Anjuman-Website.zip')
function Confirm-SourceFile([string]$Path,[string]$Name) {
  $expected = (Get-Content -LiteralPath (Join-Path $source ($Name + '.sha256')) -Raw).Trim()
  if ($expected -notmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $expected) {
    throw "Checksum mismatch for $Name. Stop and obtain a fresh package."
  }
}
foreach ($name in $names) { Confirm-SourceFile (Join-Path $source $name) $name }
if (Test-Path -LiteralPath 'E:\') {
  Write-Host "Save two code files to $destination on your own private drive."
  if ((Read-Host 'Type SAVE to copy now, or press Enter to skip') -ceq 'SAVE') {
    $folder = Join-Path $destination (Get-Date -Format 'yyyyMMdd-HHmmss')
    New-Item -ItemType Directory -Path $folder | Out-Null
    foreach ($name in $names) {
      $out = Join-Path $folder $name
      [IO.File]::Copy((Join-Path $source $name),$out,$false)
      Confirm-SourceFile $out $name
      [IO.File]::Copy((Join-Path $source ($name+'.sha256')),($out+'.sha256'),$false)
    }
    Write-Host "Saved and verified CODE ONLY in $folder" -ForegroundColor Green
  }
} else { Write-Warning 'E: missing. Nothing copied. Save the Offline folder to a private drive.' }
Write-Host 'Weekly backup prerequisites:'
$missing = 0
foreach ($cmd in 'node.exe','npm.cmd','git.exe','tar.exe','psql.exe','pg_dump.exe','pg_restore.exe') {
  if (Get-Command $cmd -CommandType Application -ErrorAction SilentlyContinue) { Write-Host "FOUND $cmd" }
  else {Write-Host "MISSING $cmd"; $missing++}
}
if ((Get-TimeZone).Id -ne 'Pakistan Standard Time') { Write-Host 'CHECK: Windows time zone'; $missing++ }
if (!(Test-Path -LiteralPath "$HOME\.aea-recovery\settings.json")) { Write-Host 'MISSING private settings. Do not share credentials.'; $missing++ }
if (!(Test-Path -LiteralPath 'E:\Anjuman-Backup\AEA-DESTINATION.txt')) { Write-Host 'MISSING approved destination marker'; $missing++ }
if (Get-ScheduledTask -TaskName 'AEA-Weekly-Backup' -ErrorAction SilentlyContinue) {
  Write-Host 'Task registered. Verify its most recent receipt separately.'
} else {Write-Host 'Weekly task not registered.'; $missing++}
Write-Host 'This check does not certify a database backup or restore.'
if ($missing) {exit 1}
