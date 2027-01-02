@echo off
rem Double-click to run Slopcord. Close this window to stop it.
cd /d "%~dp0"
where node >nul 2>nul || (echo Slopcord needs Node.js 22.13 or newer: https://nodejs.org & pause & exit /b 1)
if not exist node_modules\ws call npm install --omit=dev --no-audit --no-fund || (pause & exit /b 1)
if "%~1"=="" start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:4747"
node server\main.mjs %*
pause
