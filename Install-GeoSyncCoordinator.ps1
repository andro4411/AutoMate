# Install and start the AutoMate Geo Sync coordinator for the current Windows user.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'GeoSyncCoordinator.ps1'
if (-not (Test-Path -LiteralPath $source)) { throw 'GeoSyncCoordinator.ps1 was not found next to this installer.' }
$installDir = Join-Path $env:LOCALAPPDATA 'AutoMate\GeoSync'
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
$target = Join-Path $installDir 'GeoSyncCoordinator.ps1'
Copy-Item -LiteralPath $source -Destination $target -Force
$quote = [string][char]34
$command = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + $quote + $target + $quote
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
New-Item -Path $runKey -Force | Out-Null
Set-ItemProperty -Path $runKey -Name 'AutoMateGeoSyncCoordinator' -Value $command
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + $quote + $target + $quote)
Write-Host 'AutoMate Geo Sync Coordinator installed and started.'
Write-Host 'It will start automatically when you sign in to Windows.'
