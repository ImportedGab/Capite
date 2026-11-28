@echo off
title Capite Launcher
set "ROOT=%~dp0"
echo Stopping any existing Capite backend/frontend on ports 5000 and 3000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5000 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
start "Capite Backend" cmd /k "cd /d "%ROOT%backend" && .venv\Scripts\python.exe app.py"
start "Capite Frontend" cmd /k "cd /d "%ROOT%frontend" && set DATABASE_URL=file:./data/captions.db && npm run dev"
timeout /t 4 /nobreak >nul
start http://localhost:3000
