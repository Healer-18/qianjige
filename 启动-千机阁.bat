@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"

if exist "%~dp0千机阁.exe" (
  start "" "%~dp0千机阁.exe"
  exit /b 0
)

if not exist "%~dp0node_modules\electron\dist\electron.exe" (
  echo [千机阁] 检测到首次从源码目录启动，正在自动安装运行依赖（请保持网络畅通）...
  call npm.cmd install
  if errorlevel 1 (
    echo [千机阁] 依赖安装失败，请先确认已安装 Node.js 18+ 后重试。
    pause
    exit /b 1
  )
)

if not exist "%~dp0dist\index.html" (
  echo [千机阁] 正在编译前端界面...
  call npm.cmd run build
)

start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
