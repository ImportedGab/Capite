@echo off
title Capite Launcher
set "ROOT=%~dp0"
start "Capite Backend" cmd /k "cd /d "%ROOT%backend" && .venv\Scripts\python.exe app.py"
start "Capite Frontend" cmd /k "cd /d "%ROOT%frontend" && set DATABASE_URL=file:./data/captions.db && npm run dev"
timeout /t 4 /nobreak >nul
start http://localhost:3000
