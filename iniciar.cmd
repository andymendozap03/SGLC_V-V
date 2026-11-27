@echo off
cd /d "%~dp0"
if not exist .env (
  echo Configura primero el archivo .env siguiendo README.md.
  pause
  exit /b 1
)
echo Abre http://localhost:3000 cuando el servidor este listo.
call npm.cmd start
pause
