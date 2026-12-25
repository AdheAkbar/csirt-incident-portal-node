@echo off
cd /d "%~dp0"
echo Menjalankan CSIRT Lampung (Mode Lengkap MariaDB/XAMPP)...
start "" cmd /c "timeout /t 5 >nul && start http://127.0.0.1:3100/lapor && start http://127.0.0.1:3100/masuk-admin"
node scripts/local.js
pause
