@echo off
cd /d "%~dp0"
title CanchaYa - Servidor local
where node >nul 2>nul
if errorlevel 1 (
  echo Instala Node.js 24 LTS desde https://nodejs.org/en/download y vuelve a abrir esta ventana.
  pause
  exit /b 1
)
node scripts\start-local.mjs
pause
