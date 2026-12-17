@echo off
setlocal
title THE UNWRITTEN
cd /d "%~dp0"

echo.
echo   THE UNWRITTEN
echo   ----------------------------------------
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   Node.js was not found.
  echo   Install the Node.js LTS version from https://nodejs.org
  echo   then double-click this file again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo   First run: installing dependencies. This can take a minute...
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo   Installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo   Starting the local website...
echo   Your browser will open at http://localhost:5173
echo.
echo   Keep this window open while you use the website.
echo   Press Ctrl+C to stop it.
echo.

start "" http://localhost:5173

call npm run dev

echo.
echo   The website has stopped.
pause
endlocal
