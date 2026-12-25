@echo off
cd /d "%~dp0"
echo Menjalankan CSIRT Lampung (Mode Pratinjau UI)...
start "" cmd /c "timeout /t 2 >nul && start http://127.0.0.1:3100/lapor && start http://127.0.0.1:3100/masuk-admin"
node scripts/preview.js
pause
