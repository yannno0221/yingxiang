@echo off
title AI 无限画布 - 桌面客户端启动器
chcp 65001 >nul
echo ====================================================
echo   🎨 AI 无限画布桌面工作台 (Desktop Client)
echo ====================================================
echo.
echo 正在启动独立原生桌面客户端...
call npm.cmd run desktop
pause
