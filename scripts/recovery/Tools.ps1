# AEA-BK-03 GOV-05/09/10/11. Process-only tool resolution; no global PATH changes.
# E: location check; operator provisions private ACLs and BitLocker first.
function Initialize-AeaRecoveryLocation {
  $private='E:\Anjuman-Recovery'
  $expectedKit=Join-Path $private 'kit'
  if ($PSScriptRoot -ne $expectedKit) {throw 'Run the reviewed kit from E:\Anjuman-Recovery\kit; no C: fallback.'}
  foreach ($path in @($private,'E:\Anjuman-Backup',$expectedKit,(Join-Path $private 'tmp'),(Join-Path $private 'npm-cache'))) {
    $item=Get-Item -LiteralPath $path -ErrorAction Stop
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Recovery folder unavailable or redirected.'}
  }
  $volume=Get-BitLockerVolume -MountPoint 'E:' -ErrorAction Stop
  if ($volume.VolumeStatus -ne 'FullyEncrypted' -or $volume.ProtectionStatus -ne 'On' -or $volume.LockStatus -ne 'Unlocked') {throw 'E: must be encrypted, protected and unlocked.'}
  $allowed=@([Security.Principal.WindowsIdentity]::GetCurrent().User.Value,'S-1-5-18','S-1-5-32-544')
  foreach ($path in @($private,'E:\Anjuman-Backup',$expectedKit,(Join-Path $private 'tmp'),(Join-Path $private 'npm-cache'))) {
    $acl=Get-Acl -LiteralPath $path
    foreach ($rule in $acl.Access) {
      if ($rule.AccessControlType -eq 'Allow' -and $allowed -notcontains $rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value) {throw 'Review private recovery folder ACLs.'}
    }
  }
  $files=@('settings.json','pg_service.conf','pgpass.conf','root.crt')
  foreach($optional in 'vercel-metadata.json','runs.log') {if(Test-Path -LiteralPath (Join-Path $private $optional)) {$files += $optional}}
  foreach ($name in $files) {
    $path=Join-Path $private $name
    $item=Get-Item -LiteralPath $path -ErrorAction Stop
    if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'Invalid private configuration file.'}
    foreach ($rule in (Get-Acl -LiteralPath $path).Access) {
      if ($rule.AccessControlType -eq 'Allow' -and $allowed -notcontains $rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value) {throw 'Review private configuration ACLs.'}
    }
  }
  $settings=Get-Content -LiteralPath (Join-Path $private 'settings.json') -Raw | ConvertFrom-Json
  if ($settings.pgService -cne 'aea_backup') {throw 'Dedicated read-only service required.'}
  if ($settings.destination -ne 'E:\Anjuman-Backup') {throw 'Approved E: backup destination required.'}
  $env:TEMP=Join-Path $private 'tmp'
  $env:TMP=$env:TEMP
  $env:TMPDIR=$env:TEMP
  $env:npm_config_cache=Join-Path $private 'npm-cache'
  $env:PGSERVICEFILE=Join-Path $private 'pg_service.conf'
  $env:PGPASSFILE=Join-Path $private 'pgpass.conf'
  $env:PGSSLROOTCERT=Join-Path $private 'root.crt'
}

function Initialize-AeaRecoveryTools {
  $candidates=@()
  foreach ($major in 18,17) {
    $candidates += (Join-Path $env:ProgramFiles "PostgreSQL\$major\bin")
  }
  $existing=Get-Command pg_dump.exe -CommandType Application -ErrorAction SilentlyContinue
  if ($existing) { $candidates += (Split-Path $existing.Source -Parent) }
  $chosen=$null
  foreach ($candidate in ($candidates | Select-Object -Unique)) {
    $versions=@()
    foreach ($name in 'pg_dump.exe','pg_restore.exe','psql.exe') {
      $exe=Join-Path $candidate $name
      if (!(Test-Path -LiteralPath $exe -PathType Leaf)) { break }
      $version=& $exe --version
      if ($LASTEXITCODE -ne 0 -or $version -notmatch '\b(17|18)\.\d+') { break }
      $versions += $Matches[1]
    }
    if ($versions.Count -eq 3 -and @($versions | Select-Object -Unique).Count -eq 1) {
      $chosen=$candidate; break
    }
  }
  if (!$chosen) { throw 'A matching PostgreSQL 17 or 18 client set is required.' }
  $env:PATH="$chosen;$env:PATH"
  foreach ($name in 'node.exe','npm.cmd','git.exe','tar.exe') {
    Get-Command $name -CommandType Application -ErrorAction Stop | Out-Null
  }
  $settings=Get-Content -LiteralPath ('E:\Anjuman-Recovery\settings.json') -Raw | ConvertFrom-Json
  if ($settings.recipient -cmatch '^age1pq1') {
    if (!(Get-Command age.exe -CommandType Application -ErrorAction SilentlyContinue)) {
      $links=Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links'
      if (Test-Path -LiteralPath $links -PathType Container) { $env:PATH="$links;$env:PATH" }
    }
    Get-Command age.exe -CommandType Application -ErrorAction Stop | Out-Null
    $version=& age.exe --version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v?1\.(?:[4-9]|[1-9][0-9]+)\.') { throw 'Native age 1.4+ required for PQ recipients.' }
  }
}
