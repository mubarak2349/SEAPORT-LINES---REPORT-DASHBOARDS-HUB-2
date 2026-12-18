@echo off
setlocal EnableExtensions
rem Restores a backup into a NEW folder (MC_DEST) with robocopy (never deletes anything in the source).
if "%MC_SRC%"=="" (echo Missing MC_SRC& exit /b 2)
if "%MC_DEST%"=="" (echo Missing MC_DEST& exit /b 2)
if not exist "%MC_SRC%" (echo Source not found: %MC_SRC%& exit /b 3)
robocopy "%MC_SRC%" "%MC_DEST%" /E /COPY:DAT /R:2 /W:2 /NFL /NDL /NP /XJ >nul
set RC=%ERRORLEVEL%
if %RC% GEQ 8 (echo Robocopy failed with code %RC%& exit /b %RC%)
echo Copy complete: %MC_DEST%
exit /b 0
