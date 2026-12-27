@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PORT=8799"
set "URL=http://127.0.0.1:%PORT%"

echo ==================================================
echo   AURA // SONIC (曜声) — 本地启动器
echo   监听地址: %URL%  (已避开 8765 端口)
echo ==================================================

python -c "import fastapi, uvicorn, numpy" >nul 2>&1
if %ERRORLEVEL%==0 (
  echo [OK] 检测到 FastAPI + NumPy，启动 5ms 高精度分析服务...
  start "" powershell -NoProfile -Command "Start-Sleep -Milliseconds 1200; Start-Process '%URL%'"
  python "server\analyze_server.py"
) else (
  echo [INFO] 未安装可选高精度依赖，使用纯静态模式启动 (浏览器本地分析照常全功能运行)...
  start "" powershell -NoProfile -Command "Start-Sleep -Milliseconds 800; Start-Process '%URL%'"
  python -m http.server %PORT% --bind 127.0.0.1
)

pause
