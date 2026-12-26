@echo off
cd /d "%~dp0"
echo Menjalankan CSIRT Lampung (Pratinjau dengan database .env)...
node scripts/preview.js --open
if errorlevel 1 (
    pause
    exit /b 1
)
