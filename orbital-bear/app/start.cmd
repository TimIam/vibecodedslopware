@echo off
title Orbital Bear - keep this window open while you stream
cd /d "%~dp0"
if not exist "%~dp0server.cjs" goto notunzipped
where node >nul 2>nul
if errorlevel 1 goto nonode
:run
node server.cjs --open
if errorlevel 1 pause
exit /b

:notunzipped
echo.
echo   Unzip the whole OrbitalBear folder first, then run start.cmd from inside it.
echo.
pause
exit /b 1

:nonode
echo.
echo   Orbital Bear needs Node.js, a free program from nodejs.org.
echo.
where winget >nul 2>nul
if errorlevel 1 goto manual
choice /c YN /n /m "  Install it now? [Y/N] "
if errorlevel 2 goto manual
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
set "PATH=%PATH%;%ProgramFiles%\nodejs"
where node >nul 2>nul
if errorlevel 1 goto manual
goto run

:manual
start "" https://nodejs.org/en/download
echo   Install Node.js from the page that just opened, then run start.cmd again.
echo.
pause
exit /b 1
