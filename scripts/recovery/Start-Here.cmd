@echo off
setlocal
cd /d "%~dp0"
echo Anjuman Faisalabad - local source preservation and readiness check
echo No database export, no website changes and no subscription.
powershell.exe -NoProfile -File "%~dp0Readiness.ps1"
if errorlevel 1 echo Setup incomplete. Do not start a production update.
pause
