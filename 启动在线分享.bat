@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 星钻圣诞树 - 在线分享

set CF=%LOCALAPPDATA%\dst-preview\cloudflared.exe
if not exist "%CF%" (
  echo 未找到 cloudflared，请重新下载：
  echo https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
  pause
  exit /b 1
)

set PY_CMD=python
where python >nul 2>nul
if errorlevel 1 set PY_CMD=py

netstat -ano | findstr /r /c:"127.0.0.1:8932 .*LISTENING" >nul
if errorlevel 1 (
  echo 正在启动本地服务 ...
  start "dst-server" /min %PY_CMD% -m http.server 8932 --bind 127.0.0.1
  timeout /t 2 >nul
)

echo.
echo 正在申请公网地址，请稍候（首次约 5-15 秒）...
echo 下面出现 https://xxxx.trycloudflare.com 就是手机可打开的链接。
echo 关闭本窗口 = 停止分享。
echo.
"%CF%" tunnel --url http://127.0.0.1:8932 --no-autoupdate
pause
