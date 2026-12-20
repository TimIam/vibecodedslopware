@echo off
cd /d "%~dp0"
start "" http://localhost:4851/
node server.cjs
pause
