# AEA-BK-03 GOV-05/09/10/11. Process-only tool resolution; no global PATH changes.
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
  $settings=Get-Content -LiteralPath (Join-Path $HOME '.aea-recovery\settings.json') -Raw | ConvertFrom-Json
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
