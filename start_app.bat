@echo off
title gotIT* — GLA University Lost & Found
color 0A

echo ================================================================
echo    gotIT* -- GLA University Lost ^& Found (Production Server)
echo    Palette: Mindly Olive ^& Warm Cream (#283618 / #F7F4EE)
echo ================================================================
echo.

cd /d "%~dp0"

echo [1/3] Checking Python installation...
python --version >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python is not installed or not in PATH.
    echo Please install Python 3.10+ and re-run this script.
    pause
    exit /b 1
)

echo [2/3] Verifying dependencies...
pip show fastapi >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo Installing missing requirements from requirements.txt...
    pip install -r requirements.txt
)

echo [3/3] Launching production server on http://127.0.0.1:8000...
echo.
echo  * Server: http://127.0.0.1:8000
echo  * Classic Standalone: http://127.0.0.1:8000/classic
echo  * API Documentation: http://127.0.0.1:8000/docs
echo  * Demo User: devansh  ^|  PIN: 1234
echo.

start "" "http://127.0.0.1:8000"

python -m uvicorn main:app --host 127.0.0.1 --port 8000
pause
