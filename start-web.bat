@echo off
title AI 无限画布 - 网页端服务启动器
chcp 65001 >nul
echo ====================================================
echo   🌐 AI 无限画布桌面工作台 (Web Browser Edition)
echo ====================================================
echo.
echo 正在启动 Web 开发服务与本地原生网关...
echo 访问地址: http://localhost:5173/
echo.
start http://localhost:5173/
call npm.cmd run dev
pause
