@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-GeoSyncCoordinator.ps1"
if errorlevel 1 (
  echo.
  echo Geo Sync Coordinator installation failed.
  pause
  exit /b 1
)
echo.
echo Installation complete. You can close this window.
pause
