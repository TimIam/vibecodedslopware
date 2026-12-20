@echo off
cd /d "%~dp0"
start "" http://localhost:4853/
node server.cjs
pause
