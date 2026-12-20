@echo off
cd /d "%~dp0"
start "" http://localhost:4852/
node server.cjs
pause
