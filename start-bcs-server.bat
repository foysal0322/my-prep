@echo off
title BCS Archive Server - Port 8088
chcp 65001 >nul

echo ========================================================
echo   BCS Archive (10th-51st BCS) - Local Server Launcher
echo ========================================================
echo.

cd /d "d:\bcs-preli-question\bcs-question-bank-web"
if errorlevel 1 (
    echo [ERROR] Could not open project folder: d:\bcs-preli-question\bcs-question-bank-web
    pause
    exit /b 1
)

if not exist "dist\index.html" (
    echo [INFO] dist folder not found. Building production bundle...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed!
        pause
        exit /b 1
    )
)

echo [INFO] Starting server on http://localhost:8088/ ...
echo [INFO] Opening browser automatically in 2 seconds...
echo [TIP]  Keep this window open while studying. Press Ctrl+C to stop.
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8088/"
call npx vite preview --host 0.0.0.0 --port 8088 --strictPort

echo.
echo [INFO] Server stopped.
pause
