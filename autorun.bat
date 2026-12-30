@echo off
setlocal EnableExtensions
title Kirkyboy Studio Launcher
rem Runs from any folder, including paths with spaces or parentheses.
cd /d "%~dp0"
if errorlevel 1 (
  echo Could not open the folder where this launcher lives.
  pause
  exit /b 1
)

echo ========================================
echo   Kirkyboy Studio - One-Click Launcher
echo ========================================
echo.

rem --- refuse to start if Studio port 5173 is already taken ---
netstat -ano | findstr /R /C:":5173 .*LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo [ERROR] Port 5173 is already in use by another program or another Kirkyboy window.
  echo Close the other Kirkyboy / Vite windows, then run this file again.
  echo To find the program: run  netstat -ano ^| findstr :5173
  pause
  exit /b 1
)
rem --- refuse to start if API port 5174 is already taken ---
netstat -ano | findstr /R /C:":5174 .*LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo [ERROR] Port 5174 is already in use by another program or another Kirkyboy window.
  echo Close the other Kirkyboy / Vite windows, then run this file again.
  echo To find the program: run  netstat -ano ^| findstr :5174
  pause
  exit /b 1
)

rem --- 0. Check Node.js and npm are installed ---
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found.
  echo Install the LTS version from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js from https://nodejs.org
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo Node.js %%v found.
echo.

rem --- 1. Install dependencies (first run, or after an update) ---
if exist "node_modules\remotion\package.json" if exist "node_modules\vite\package.json" goto :deps_ok
echo [1/3] Installing dependencies. This takes a few minutes the first time...
call npm install
if errorlevel 1 (
  echo.
  echo [ERROR] npm install failed. Copy the messages above and send them to support.
  pause
  exit /b 1
)
:deps_ok
echo [1/3] Dependencies ready.
echo.

rem --- 2. API server (scraper + MP4 export) in the background, same window ---
echo [2/3] Starting API server on port 5174...
start "" /b node server.mjs
timeout /t 3 /nobreak >nul

rem --- 3. Open the studio and run the UI in this window ---
echo [3/3] Starting Studio on port 5173...
start "" http://localhost:5173
echo.
echo Studio is running. Close this window to stop it.
echo.
call npm run dev
if errorlevel 1 (
  echo.
  echo [ERROR] The Studio stopped with an error. Check the messages above.
  echo Common cause: port 5173 or 5174 is already in use by another program.
  pause
  exit /b 1
)
pause
