# Install and start the AutoMate Geo Sync coordinator for the current Windows user.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'GeoSyncCoordinator.ps1'
if (-not (Test-Path -LiteralPath $source)) { throw 'GeoSyncCoordinator.ps1 was not found next to this installer.' }
$installDir = Join-Path $env:LOCALAPPDATA 'AutoMate\GeoSync'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
$target = Join-Path $installDir 'GeoSyncCoordinator.ps1'
Copy-Item -LiteralPath $source -Destination $target -Force
$port = 32189
$stdoutLog = Join-Path $installDir 'coordinator.stdout.log'
$stderrLog = Join-Path $installDir 'coordinator.stderr.log'
$quote = [string][char]34
$arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + $quote + $target + $quote
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
New-Item -Path $runKey -Force | Out-Null
Set-ItemProperty -Path $runKey -Name 'AutoMateGeoSyncCoordinator' -Value ('powershell.exe ' + $arguments)
$probe = New-Object System.Net.Sockets.TcpClient
try {
  $async = $probe.BeginConnect('127.0.0.1', $port, $null, $null)
  $alreadyRunning = $async.AsyncWaitHandle.WaitOne(250, $false) -and $probe.Connected
} catch { $alreadyRunning = $false }
finally { $probe.Close() }
if (-not $alreadyRunning) {
  Remove-Item -LiteralPath $stdoutLog,$stderrLog -Force -ErrorAction SilentlyContinue
  Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList $arguments -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog | Out-Null
}
Start-Sleep -Seconds 2
$probe = New-Object System.Net.Sockets.TcpClient
try {
  $async = $probe.BeginConnect('127.0.0.1', $port, $null, $null)
  $started = $async.AsyncWaitHandle.WaitOne(1500, $false) -and $probe.Connected
} catch { $started = $false }
finally { $probe.Close() }
if (-not $started) {
  Write-Host 'Geo Sync Coordinator did not start. PowerShell error log:' -ForegroundColor Red
  if (Test-Path -LiteralPath $stderrLog) { Get-Content -LiteralPath $stderrLog }
  if (Test-Path -LiteralPath $stdoutLog) { Get-Content -LiteralPath $stdoutLog }
  throw 'The coordinator is not listening on 127.0.0.1:32189. Send the error shown above.'
}
Write-Host 'AutoMate Geo Sync Coordinator is running and listening on 127.0.0.1:32189.' -ForegroundColor Green
Write-Host 'Startup has been registered for the current Windows user.'
Write-Host ('Logs: ' + $installDir)
