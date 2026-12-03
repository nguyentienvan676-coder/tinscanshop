@echo off
chcp 65001 >nul
title TINSCAN - Tao link cong khai
cd /d "%~dp0"

echo ==========================================================
echo   TAO LINK CONG KHAI CHO WEBSITE TINSCAN
echo ==========================================================
echo.
echo  Yeu cau: start.bat dang chay (website o cong 3000)
echo.
echo  Cach 1 - Serveo (khong can cai gi, dung SSH co san tren Windows)
echo    Link dang https://xxxx.serveousercontent.com
echo    Khach moi vao se thay 1 trang canh bao cua Serveo,
echo    bam "Continue to Site" la vao web.
echo.
echo  Cach 2 - Cloudflare Tunnel (khong co trang canh bao, can cai)
echo    winget install --id Cloudflare.cloudflared
echo ----------------------------------------------------------
echo.

where cloudflared >nul 2>nul
if not errorlevel 1 (
  echo [Cloudflare] Dang tao link https://xxxx.trycloudflare.com ...
  echo Giu cua so nay mo de link con hoat dong.
  echo.
  cloudflared tunnel --url http://localhost:3000 --no-autoupdate
  pause
  exit /b 0
)

echo [Serveo] Dang tao link... doi 5-10 giay.
echo Link se hien o dong: Forwarding HTTP traffic from https://...
echo Giu cua so nay mo de link con hoat dong.
echo.
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:localhost:3000 serveo.net
pause
