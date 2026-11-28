@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-public.ps1" -StopExisting %*
if errorlevel 1 pause
