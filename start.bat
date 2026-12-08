@echo off
title DocuFlow Local Server
echo Starting DocuFlow at http://localhost:8585 ...
start "" "http://localhost:8585"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8585
pause
