@echo off
rem Starts PlacementIQ on this computer. Close the three PlacementIQ windows to stop it.
cd /d "%~dp0"
start "PlacementIQ database" /min /D "%~dp0backend" cmd /k node scripts\localDb.js
start "PlacementIQ server" /min /D "%~dp0backend" cmd /k "ping -n 7 127.0.0.1 >nul & node server.js"
start "PlacementIQ pages" /min /D "%~dp0frontend" cmd /k node node_modules\vite\bin\vite.js
echo Starting PlacementIQ. Your browser opens in a few seconds.
ping -n 13 127.0.0.1 >nul
if not "%1"=="quiet" start "" http://localhost:5173
