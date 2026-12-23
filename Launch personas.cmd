@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install a current Node.js LTS from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
if not exist "node_modules\playwright\package.json" (
  echo Live personas need the pinned development packages and a local Chrome or Edge browser.
  choice /C YN /M "Install packages here using npm ci --ignore-scripts"
  if errorlevel 2 exit /b 0
  call npm.cmd ci --ignore-scripts
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.mjs --game examples/garden.html --pilot examples/garden-personas.mjs --open
if errorlevel 1 pause
