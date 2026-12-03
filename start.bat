@echo off
chcp 65001 >nul
title TINSCAN - Server
cd /d "%~dp0"

echo ============================================
echo   TINSCAN - khoi dong website
echo ============================================
echo.

if not exist "data" mkdir data

echo  Website      : http://localhost:3000
echo  May khac/phone: http://192.168.1.5:3000
echo  Quan tri     : http://localhost:3000/admin.html
echo  Tai khoan KH : http://localhost:3000/tai-khoan.html
echo.
echo  (Dong cua so nay = tat website)
echo --------------------------------------------
echo.

node server.js
if errorlevel 1 (
  echo.
  echo [LOI] Khong chay duoc server. Kiem tra Node.js da cai chua: node -v
  pause
)
pause
