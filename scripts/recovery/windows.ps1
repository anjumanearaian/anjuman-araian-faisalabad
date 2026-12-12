# AEA-BK-01 GOV-01/09/10. Install once as the backup custodian, never as SYSTEM.
param([ValidateSet('Install','Confirm','Weekly','Remove')][string]$Mode='Confirm')
$ErrorActionPreference='Stop'
$key='HKCU:\Software\Classes\aeabackup'
$task='AEA-Weekly-Backup'
$homeDir=Join-Path $HOME '.aea-recovery'
if ($Mode -eq 'Remove') {
  Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
  Remove-Item $key -Recurse -ErrorAction SilentlyContinue
  return
}
if ($Mode -eq 'Install') {
  if ((Get-TimeZone).Id -ne 'Pakistan Standard Time') { throw 'Set Pakistan timezone first' }
  if ((Test-Path $key) -or (Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue)) { throw 'Already registered' }
  if (!(Test-Path "$homeDir\settings.json")) { throw 'Configure private settings first' }
  foreach ($cmd in 'git','node','tar','pg_dump','pg_restore','psql') { Get-Command $cmd -CommandType Application | Out-Null }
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
Set-Location -LiteralPath $homeDir
& node "$PSScriptRoot\backup.mjs" $Mode.ToLowerInvariant()
$result=$LASTEXITCODE
Add-Content -LiteralPath "$homeDir\runs.log" -Value ("{0:o} {1} exit={2}" -f (Get-Date),$Mode,$result)
if ($Mode -eq 'Confirm') { Read-Host 'Press Enter to close' | Out-Null }
exit $result
