@echo off
setlocal
cd /d "%~dp0"
title HypeDrop benchmark
echo.
echo  Close HypeDrop, your browser and downloads first. Plug a laptop in.
echo  Do not touch the computer while it runs.
echo.
echo   1  Quick check, about 2 minutes. Start with this one.
echo   2  Full test with the built-in test scene, about 25 minutes.
echo   3  Full test with a real game, about 25 minutes. Needs PresentMon.exe in this folder.
echo.
choice /c 123 /n /m "Type 1, 2 or 3: "
if errorlevel 3 goto game
if errorlevel 2 goto full
node.exe bench\run.mjs --check --h264
goto end
:full
node.exe bench\run.mjs --h264
goto end
:game
if not exist PresentMon.exe (
  echo PresentMon.exe is missing. The page bench\README.md says where to get it.
  goto end
)
set /p game="Part of the game's window title: "
node.exe bench\run.mjs --h264 --window "%game%" --presentmon PresentMon.exe
:end
echo.
pause
