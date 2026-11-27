@echo off
cd /d "%~dp0"
echo Instalando procedimientos en la base configurada en .env...
call npm.cmd run db:install
pause
