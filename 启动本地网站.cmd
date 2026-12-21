@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys" >nul 2>nul
  if not errorlevel 1 (
    py -3 -X utf8 "%~dp0server.py"
    goto :end
  )
)
set "PYTHON_EXE="
for /d %%D in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime*") do (
  if exist "%%~fD\dependencies\python\python.exe" set "PYTHON_EXE=%%~fD\dependencies\python\python.exe"
)
if defined PYTHON_EXE (
  "%PYTHON_EXE%" -X utf8 "%~dp0server.py"
  goto :end
)
where python >nul 2>nul
if not errorlevel 1 (
  python -X utf8 "%~dp0server.py"
  goto :end
)
echo 没有找到 Python 3。请直接双击“打开网站.cmd”或 index.html 离线使用。
:end
pause
