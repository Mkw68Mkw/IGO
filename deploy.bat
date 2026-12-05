@echo off
setlocal

REM ============================================================
REM OMS Rad – bauen und nach Tomcat 9 deployen
REM Voraussetzung: CATALINA_HOME zeigt auf Tomcat 9.0.120
REM ============================================================

if "%CATALINA_HOME%"=="" (
  echo CATALINA_HOME ist nicht gesetzt.
  echo Beispiel:
  echo   set CATALINA_HOME=C:\Users\mkw68\Downloads\apache-tomcat-9.0.120-windows-x64\apache-tomcat-9.0.120
  exit /b 1
)

if not exist "%CATALINA_HOME%\bin\startup.bat" (
  echo Ungueltige CATALINA_HOME:
  echo   %CATALINA_HOME%
  exit /b 1
)

cd /d "%~dp0"

echo.
echo [1/4] Kompilieren...
call compile.bat
if errorlevel 1 exit /b 1

echo.
echo [2/4] Nach webapps\OMS_Rad kopieren...
if not exist "%CATALINA_HOME%\webapps\OMS_Rad" (
  mkdir "%CATALINA_HOME%\webapps\OMS_Rad"
)

robocopy "%CD%" "%CATALINA_HOME%\webapps\OMS_Rad" /E /NFL /NDL /NJH /NJS /nc /ns /np ^
  /XD .git .cursor target
if errorlevel 8 (
  echo Robocopy fehlgeschlagen.
  exit /b 1
)

echo.
echo [3/4] Tomcat neu starten...
call "%CATALINA_HOME%\bin\shutdown.bat"
timeout /t 4 /nobreak >nul
call "%CATALINA_HOME%\bin\startup.bat"

echo.
echo [4/4] Fertig.
echo App:  http://localhost:8080/OMS_Rad/
echo Admin: http://localhost:8080/OMS_Rad/admin.html
echo Daten: %CATALINA_HOME%\oms-rad-data\
echo.
echo Browser bei Bedarf mit Strg+F5 hard-refreshen.
endlocal
