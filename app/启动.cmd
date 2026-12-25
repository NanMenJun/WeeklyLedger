@echo off
chcp 65001 >nul
"%~dp0runtime\node.exe" "%~dp0launcher.cjs"
if errorlevel 1 pause
