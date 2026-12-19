# AEA-BK-03 / GOV-01/05/09/10/11/12: read-only local readiness, never outputs secrets.
[CmdletBinding()]
param([string]$RecoveryHome = 'E:\Anjuman-Recovery')
$ErrorActionPreference='Stop'
$settingsFile=Join-Path $RecoveryHome 'settings.json'
$settingsPresent=Test-Path -LiteralPath $settingsFile -PathType Leaf
$configValid=$false; $target=$null; $drive=$null; $markerValid=$false; $archiveCount=0; $receiptCount=0
$targetExists=$false; $drivePresent=$false; $targetProtection='UNVERIFIED'; $systemProtection='UNVERIFIED'
$pgServiceReady=$false; $recipientConfigured=$false; $metadataConfigured=$false
if ($settingsPresent) {
  try {
    $cfg=Get-Content -LiteralPath $settingsFile -Raw | ConvertFrom-Json
    $pgServiceReady=($cfg.pgService -ceq 'aea_backup')
    $recipientConfigured=($cfg.recipient -is [string] -and $cfg.recipient -cmatch '^age1')
    $metadataConfigured=([bool]$cfg.vercelToken -or ($cfg.vercelSnapshotVerified -eq $true -and (Test-Path -LiteralPath (Join-Path $RecoveryHome 'vercel-metadata.json') -PathType Leaf)))
    if ($cfg.destination -is [string] -and $cfg.destination -match '^[A-Za-z]:\\[^:*?"<>|]+$') {
      $target=[IO.Path]::GetFullPath($cfg.destination)
      $drive=[IO.Path]::GetPathRoot($target).Substring(0,2)
      $configValid=$true
      $drivePresent=Test-Path -LiteralPath ($drive+'\') -PathType Container
      $targetExists=Test-Path -LiteralPath $target -PathType Container
      if ($targetExists) {
        $markerFile=Join-Path $target 'AEA-DESTINATION.txt'
        if (Test-Path -LiteralPath $markerFile -PathType Leaf) {
          $markerValid=((Get-Content -LiteralPath $markerFile -Raw).Trim() -ceq 'AEA-BK-01')
        }
        $archiveCount=@(Get-ChildItem -LiteralPath $target -File -Filter '*.tar.age' -ErrorAction SilentlyContinue).Count
        $receiptCount=@(Get-ChildItem -LiteralPath $target -File -Filter '*.tar.age.json' -ErrorAction SilentlyContinue).Count
      }
    }
  } catch {
    # Do not print the parse exception: it might contain local settings values.
    $configValid=$false
  }
}
function Get-AeaProtection([string]$mount) {
  if (!$mount -or !(Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue)) {return 'UNVERIFIED'}
  try {
    $v=Get-BitLockerVolume -MountPoint $mount -ErrorAction Stop
    if ($v.VolumeStatus -eq 'FullyEncrypted' -and $v.ProtectionStatus -eq 'On') {return 'BITLOCKER_ON'}
    return 'NOT_VERIFIED_ENCRYPTED'
  } catch {return 'UNVERIFIED'}
}
if ($drivePresent) {$targetProtection=Get-AeaProtection $drive}
if ($env:SystemDrive) {$systemProtection=Get-AeaProtection $env:SystemDrive}
$task=$null; $taskInfo=$null; $taskState='NOT_FOUND_OR_UNAVAILABLE'
try {
  $task=Get-ScheduledTask -TaskName 'AEA-Weekly-Backup' -ErrorAction Stop
  $taskState=[string]$task.State
  $taskInfo=Get-ScheduledTaskInfo -TaskName 'AEA-Weekly-Backup' -ErrorAction Stop
} catch {}
$tools=@('node.exe','npm.cmd','git.exe','tar.exe') | ForEach-Object {
  [pscustomobject]@{Name=$_;OnPath=[bool](Get-Command $_ -CommandType Application -ErrorAction SilentlyContinue)}
}
$pg=[bool](Get-Command pg_dump.exe -CommandType Application -ErrorAction SilentlyContinue) -or
    (Test-Path -LiteralPath (Join-Path $env:ProgramFiles 'PostgreSQL\17\bin\pg_dump.exe')) -or
    (Test-Path -LiteralPath (Join-Path $env:ProgramFiles 'PostgreSQL\18\bin\pg_dump.exe'))
[pscustomobject]@{
  Status='READINESS_ONLY_NOT_BACKUP_CERTIFICATION'
  RecoveryHomeOnApprovedE=($RecoveryHome -ieq 'E:\Anjuman-Recovery'); SettingsPresent=$settingsPresent; SettingsDestinationValid=$configValid
  DestinationMatchesApprovedE=($target -ieq 'E:\Anjuman-Backup'); DestinationDrive=$drive; DestinationDrivePresent=$drivePresent; DestinationFolderPresent=$targetExists
  DestinationMarkerValid=$markerValid; DestinationEncryption=$targetProtection; SystemDriveEncryption=$systemProtection
  KeyRecipientConfigured=$recipientConfigured; BackupServiceNameConfigured=$pgServiceReady; MetadataModeConfigured=$metadataConfigured
  KitPresent=(Test-Path -LiteralPath (Join-Path $RecoveryHome 'kit\backup.mjs') -PathType Leaf)
  InstallerPresent=(Test-Path -LiteralPath (Join-Path $RecoveryHome 'kit\Install-Weekly.ps1') -PathType Leaf)
  ProtocolRegistered=(Test-Path -LiteralPath 'HKCU:\Software\Classes\aeabackup\shell\open\command')
  WeeklyTaskState=$taskState
  LastTaskResult=if ($taskInfo) {$taskInfo.LastTaskResult}else{$null}
  NextRun=if ($taskInfo) {$taskInfo.NextRunTime.ToString('s')}else{$null}
  ArchiveCount=$archiveCount; ReceiptCount=$receiptCount
  PakistanTimezone=((Get-TimeZone).Id -eq 'Pakistan Standard Time')
  PostgresClientCandidatePresent=$pg
  Prerequisites=$tools
  RestoreVerified='UNVERIFIED_REQUIRES_INDEPENDENT_EVIDENCE'
} | ConvertTo-Json -Depth 4
