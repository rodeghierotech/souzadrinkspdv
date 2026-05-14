@echo off
cd /d "%~dp0"
call npm.cmd run build
call npm.cmd run start -- -H 127.0.0.1 -p 3000
