# AEA-BK-01 GOV-01/09/10. Install once as the backup custodian, never as SYSTEM.
param([ValidateSet('Install','Confirm','Weekly','Remove')][string]$Mode='Confirm')
$ErrorActionPreference='Stop'
$key='HKCU:\Software\Classes\aeabackup'
$task='AEA-Weekly-Backup'
$homeDir='E:\Anjuman-Recovery'
if ($Mode -eq 'Remove') {
  Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item $key -Recurse -ErrorAction SilentlyContinue
  return
}
if ($Mode -eq 'Install') {
  if ((Get-TimeZone).Id -ne 'Pakistan Standard Time') { throw 'Set Pakistan timezone first' }
  if ((Test-Path $key) -or (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue)) { throw 'Already registered' }
  if (!(Test-Path "$homeDir\settings.json")) { throw 'Configure private settings first' }
  . "$PSScriptRoot\Tools.ps1"
  Initialize-AeaRecoveryLocation
  Initialize-AeaRecoveryTools
  $exe="$PSHOME\powershell.exe"
  if (!(Test-Path $exe)) { throw 'Install using Windows PowerShell 5.1' }
  $params='-NoProfile -File "'+$PSCommandPath+'" -Mode '
  $action=New-ScheduledTaskAction -Execute $exe -Argument ($params+'Weekly')
  $trigger=New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At '11:00PM'
  $options=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 3) -RestartCount 1 -RestartInterval (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $task -Trigger $trigger -Action $action -Settings $options -Description 'AEA-BK-01 weekly archive for the signed-in custodian' | Out-Null
  New-Item "$key\shell\open\command" -Force | Out-Null
  Set-Item $key -Value 'URL:Anjuman local backup'
  New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' | Out-Null
  # Ignore all input from the browser. Never accept a URL, command, filename or token.
  Set-Item "$key\shell\open\command" -Value ('"'+$exe+'" '+$params+'Confirm')
  return
}
if ($Mode -eq 'Confirm') {
  if ((Read-Host 'Only if YOU requested an Anjuman backup, type BACKUP') -cne 'BACKUP') { exit 2 }
}
. "$PSScriptRoot\Tools.ps1"
try { Initialize-AeaRecoveryLocation } catch {
  Write-Error 'E: recovery location preflight failed. No C: fallback.' -ErrorAction Continue
  exit 1
}
try { Initialize-AeaRecoveryTools } catch {
  Add-Content -LiteralPath "$homeDir\runs.log" -Value ("{0:o} {1} exit=1" -f (Get-Date),$Mode)
  Write-Error 'Backup tool preflight failed. Check the private installation.' -ErrorAction Continue
  exit 1
}
Set-Location -LiteralPath $homeDir
& node "$PSScriptRoot\backup.mjs" $Mode.ToLowerInvariant()
$result=$LASTEXITCODE
Add-Content -LiteralPath "$homeDir\runs.log" -Value ("{0:o} {1} exit={2}" -f (Get-Date),$Mode,$result)
if ($Mode -eq 'Confirm') { Read-Host 'Press Enter to close' | Out-Null }
exit $result
