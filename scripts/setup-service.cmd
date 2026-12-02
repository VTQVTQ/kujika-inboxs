@echo off
REM Chay 1 LAN DUY NHAT, TREN CHINH MAY SERVER (khong chay tu xa qua UNC),
REM de dang ky Windows Service qua NSSM cho .next\standalone cua Kho.
REM Sau khi da dang ky, cac lan deploy sau chi can dung scripts\deploy-pro.cmd / deploy-test.cmd tren may dev.
REM
REM Neu server da duoc cai dat day du bang deploy\install.ps1 (PostgreSQL, IIS, .env, service...)
REM thi KHONG can chay file nay nua - service da co san. File nay danh cho truong hop chi can dang ky
REM rieng Windows Service (vi du server da co PostgreSQL/IIS tu truoc, chi thieu buoc nay).

setlocal

set SERVICE_NAME=rvsc-approval
set APP_DIR=C:\work\production\rvsc-approval
set NODE_EXE=C:\Program Files\nodejs\node.exe
set LOG_DIR=%APP_DIR%\logs

if not exist "%APP_DIR%\server.js" (
  echo [LOI] Khong thay %APP_DIR%\server.js - hay copy .next\standalone len %APP_DIR% truoc bang scripts\deploy-pro.cmd, hoac sua APP_DIR cho dung.
  exit /b 1
)

if not exist "%APP_DIR%\.env" (
  echo [LOI] Khong thay %APP_DIR%\.env - tao file nay truoc khi dang ky service, xem .env.example va docs\trien-khai-iis-offline.md muc F.4.
  exit /b 1
)

if not exist "%NODE_EXE%" (
  echo [LOI] Khong tim thay node.exe tai %NODE_EXE% - sua lai bien NODE_EXE cho dung.
  exit /b 1
)

where nssm >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay nssm trong PATH. Tai nssm-2.24.zip tu nssm.cc, giai nen roi them vao PATH hoac doi vao %APP_DIR%\tools\nssm.exe va sua lai file nay.
  exit /b 1
)

if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"

echo Dang dang ky service %SERVICE_NAME% ...
nssm install %SERVICE_NAME% "%NODE_EXE%" "server.js"
nssm set %SERVICE_NAME% AppDirectory "%APP_DIR%"
nssm set %SERVICE_NAME% AppStdout "%LOG_DIR%\stdout.log"
nssm set %SERVICE_NAME% AppStderr "%LOG_DIR%\stderr.log"
nssm set %SERVICE_NAME% AppRotateFiles 1
nssm set %SERVICE_NAME% AppRotateBytes 10485760
nssm set %SERVICE_NAME% Start SERVICE_AUTO_START
nssm set %SERVICE_NAME% AppEnvironmentExtra NODE_ENV=production PORT=9007 HOSTNAME=127.0.0.1

echo.
echo Dang ky xong. Kiem tra bang: sc query %SERVICE_NAME%
echo Chay lan dau bang: sc start %SERVICE_NAME%
echo Sau do dung scripts\deploy-pro.cmd (hoac deploy-test.cmd) tren may dev cho cac lan sau.
echo.
echo Luu y: service dang chay bang tai khoan LocalSystem. Neu can quyen domain
echo (vi du de doc nhom AD), dat tai khoan dich vu: nssm set %SERVICE_NAME% ObjectName ^<DOMAIN\tai-khoan^> ^<mat-khau^>

endlocal
