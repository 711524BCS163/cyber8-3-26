@echo off
title SafeGuard Shield Server
echo.
echo  ==========================================
echo   SafeGuard Shield - Starting API Server
echo  ==========================================
echo.

cd /d "%~dp0server"

REM Activate virtual environment if it exists
if exist "venv\Scripts\activate.bat" (
    call venv\Scripts\activate.bat
) else (
    echo [INFO] No venv found, using system Python
)

echo [INFO] Installing dependencies...
pip install -r requirements.txt --quiet

echo [INFO] Starting FastAPI server on http://127.0.0.1:5051
echo [INFO] Open chrome://extensions and load the /extension folder
echo [INFO] Keep this window open while using SafeGuard Shield
echo.

python -m uvicorn main:app --host 127.0.0.1 --port 5051

pause
