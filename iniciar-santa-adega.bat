@echo off
cd /d %~dp0

echo Iniciando Santa Adega...

start "" cmd /c "npm run start"

timeout /t 5 >nul

start brave --app=http://localhost:3000