@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Playtest Observatory requires Node.js 20 or newer.
  echo Install a current LTS build from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
