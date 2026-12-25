@echo off
setlocal

if "%CATALINA_HOME%"=="" (
  echo CATALINA_HOME ist nicht gesetzt.
  echo Bitte auf die Tomcat-9.0.120-Installation setzen und erneut ausfuehren.
  exit /b 1
)

if not exist "%CATALINA_HOME%\lib\servlet-api.jar" (
  echo servlet-api.jar nicht gefunden unter:
  echo   %CATALINA_HOME%\lib\servlet-api.jar
  exit /b 1
)

if not exist "WEB-INF\classes" mkdir "WEB-INF\classes"

javac -encoding UTF-8 ^
  -cp "%CATALINA_HOME%\lib\servlet-api.jar" ^
  -d "WEB-INF\classes" ^
  "WEB-INF\src\omsrad\CsvStore.java" ^
  "WEB-INF\src\omsrad\DataBootstrap.java" ^
  "WEB-INF\src\omsrad\DataServlet.java" ^
  "WEB-INF\src\omsrad\ExecuteServlet.java" ^
  "WEB-INF\src\omsrad\PositionServlet.java"

if errorlevel 1 (
  echo Kompilierung fehlgeschlagen.
  exit /b 1
)

echo OK: WEB-INF\classes\omsrad\*.class
endlocal
