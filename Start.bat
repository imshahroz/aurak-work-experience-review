@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || goto :portal_folder_error
title AURAK Internship Management
echo.
echo  AURAK Internship Management
echo  ---------------------------
echo.
rem Keep the environment and pip's temporary files out of the OneDrive project path.
if not defined LOCALAPPDATA goto :local_folder_error
set "AURAK_RUNTIME=%LOCALAPPDATA%\AURAK\internship"
set "AURAK_VENV=%AURAK_RUNTIME%\venv"
set "AURAK_PY=%AURAK_VENV%\Scripts\python.exe"
set "AURAK_TEMP=%AURAK_RUNTIME%\tmp"
if not exist "%AURAK_TEMP%\" mkdir "%AURAK_TEMP%"
if not exist "%AURAK_TEMP%\" goto :local_folder_error
set "TEMP=%AURAK_TEMP%"
set "TMP=%AURAK_TEMP%"

echo [1/3] Preparing the local Python environment...
if exist "%AURAK_PY%" goto :check_environment
py -3 -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if errorlevel 1 goto :try_python
py -3 -m venv "%AURAK_VENV%"
if errorlevel 1 goto :environment_error
goto :check_environment

:try_python
python -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if errorlevel 1 goto :no_python
python -m venv "%AURAK_VENV%"
if errorlevel 1 goto :environment_error

:check_environment
"%AURAK_PY%" -m pip --version >nul 2>&1
if not errorlevel 1 goto :install
"%AURAK_PY%" -m ensurepip --upgrade
if errorlevel 1 goto :environment_error

:install
echo [2/3] Installing required packages in this portal environment...
"%AURAK_PY%" -m pip --isolated install --disable-pip-version-check --no-cache-dir -q -r "%~dp0requirements.txt"
if errorlevel 1 goto :install_error
"%AURAK_PY%" -c "from zoneinfo import ZoneInfo; ZoneInfo('Asia/Dubai')"
if errorlevel 1 goto :timezone_error
echo.
echo Local demonstration - choose your role in the browser.
echo [3/3] Opening the portal at http://127.0.0.1:8000
start "" "http://127.0.0.1:8000"
echo.
echo Keep this window open while you use the portal.
echo Press Ctrl+C here when you are finished.
echo.
"%AURAK_PY%" -m uvicorn prototype:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto :server_error
goto :end
:no_python
echo Python 3 was not found. Install Python 3.11 or newer, then double-click Start.bat again.
goto :pause
:portal_folder_error
echo The portal folder could not be opened. Keep Start.bat beside requirements.txt.
goto :pause
:local_folder_error
echo The local Windows application data folder could not be opened or written to.
goto :pause
:environment_error
echo Python could not prepare the portal environment at:
echo "%AURAK_VENV%"
echo See the error above. Your portal records have not moved.
goto :pause
:install_error
echo Package installation failed. See the error above.
echo Python environment: "%AURAK_VENV%"
goto :pause
:timezone_error
echo Dubai time-zone data is unavailable in this portal environment.
echo Run: "%AURAK_PY%" -m pip install tzdata
goto :pause
:server_error
echo The portal could not start. Port 8000 may already be in use, or a required file is missing.
:pause
echo.
pause
:end
endlocal
