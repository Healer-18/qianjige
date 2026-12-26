@echo off
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist "dist\index.html" (
  call npm.cmd run build
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
