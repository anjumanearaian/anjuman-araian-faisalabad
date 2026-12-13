@echo off
setlocal
cd /d "%~dp0"
node.exe recovery-local\windows.mjs check
if errorlevel 1 echo Check Node.js 22 and the local Docker engine.
pause
