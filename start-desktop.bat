@echo off
title AI 无限画布桌面工作台
chcp 65001 >nul
echo ====================================================
echo   🎨 AI 无限画布桌面工作台 (Desktop Client)
echo ====================================================
echo.
echo 正在构建并启动 Electron 桌面客户端...
call npm.cmd run desktop
pause
