@echo off
title Seapol Automation Helper
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (echo Node.js is required. Install the LTS version from https://nodejs.org and run this file again.& pause& exit /b 1)
echo Starting the helper... keep this window open.
node server.js
pause
