@echo off
title Orbital Bear
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Orbital Bear needs Node.js, which is free.
  echo Install it from https://nodejs.org/ then run this file again.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
start "" http://localhost:4848/
node server.cjs
pause
