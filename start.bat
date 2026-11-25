@echo off
set "PATH=%~dp0node-bin\node-v20.18.0-win-x64;%PATH%"
echo Starting FridgeON dev server...
npm run dev
pause
