@echo off
setlocal EnableExtensions
rem Creates Client\FY xxxx-xx and the sub-folders. Parameters come from environment variables set by the helper.
if "%MC_ROOT%"=="" (echo Missing MC_ROOT& exit /b 2)
if "%MC_CLIENT%"=="" (echo Missing MC_CLIENT& exit /b 2)
if "%MC_FY%"=="" (echo Missing MC_FY& exit /b 2)
set "BASEDIR=%MC_ROOT%\%MC_CLIENT%\FY %MC_FY%"
if not exist "%BASEDIR%" mkdir "%BASEDIR%"
if errorlevel 1 (echo Could not create %BASEDIR%& exit /b 3)
for %%S in (%MC_SUBS%) do if not exist "%BASEDIR%\%%~S" mkdir "%BASEDIR%\%%~S"
echo Created %BASEDIR%
exit /b 0
