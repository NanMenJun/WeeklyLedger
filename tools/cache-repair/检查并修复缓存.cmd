@echo off
chcp 65001 >nul
setlocal DisableDelayedExpansion
if not exist "%~dp0runtime\node.exe" (
 echo 请把修复包内的两个文件一起解压到原启动.cmd旁边再运行。
 pause
 exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0cache-repair.cjs"
pause
