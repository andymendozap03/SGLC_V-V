@echo off
cd /d "%~dp0"
if not exist .env (
  echo Configura primero el archivo .env siguiendo README.md.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe (
  echo Crea el entorno .venv e instala requirements-dev.txt siguiendo README.md.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m scripts.instalar_bd
pause
