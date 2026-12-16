@echo off
setlocal
set "ROOT_DIR=%~dp0"

if not exist "%ROOT_DIR%backend\.venv\Scripts\python.exe" (
    echo Running preflight setup check...
    python "%ROOT_DIR%setup.py"
)

echo Starting Surround Wave Backend (http://127.0.0.1:8000)...
start "Surround Wave Backend" /D "%ROOT_DIR%backend" "%ROOT_DIR%backend\.venv\Scripts\uvicorn.exe" app.main:app --host 127.0.0.1 --port 8000

echo Starting Surround Wave Frontend (http://127.0.0.1:5173)...
start "Surround Wave Frontend" /D "%ROOT_DIR%frontend" cmd /c "npm run dev"

echo.
echo Surround Wave is running! Open http://127.0.0.1:5173 in your browser.
pause
