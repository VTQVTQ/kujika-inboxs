@echo off
REM Giong het scripts\deploy-pro.cmd, chi khac SERVER dich (moi truong test). Xem comment day du trong deploy-pro.cmd.
REM cmdkey /add:fsvm013w11e /user:fsvm013w11e\<TenAccountAdmin>  (chay 1 lan tren may dev, xem deploy-pro.cmd)

setlocal

REM Luon chay tu thu muc goc repo (cha cua scripts\), bat ke script duoc goi tu dau (double-click, cd vao scripts\...)
cd /d "%~dp0.."

set SERVER=fsvm013w11e
set SERVICE_NAME=rvsc-approval
set DEST=\\%SERVER%\work\production\rvsc-approval
set SRC=.next\standalone

echo [1/4] npm run build (standalone) ...
call npm run build
if errorlevel 1 (
  echo [LOI] Build that bai, huy deploy.
  exit /b 1
)

if not exist "%SRC%\server.js" (
  echo [LOI] Khong thay %SRC%\server.js - build khong sinh ra standalone output nhu mong doi ^(xem next.config.ts: output "standalone"^).
  exit /b 1
)

REM Lan deploy dau tien tren 1 server: service CHUA ton tai (chua chay scripts\setup-service.cmd) -
REM khong coi la loi, chi bo qua dung/khoi dong, copy file xong roi nhac dang ky service.
set SERVICE_EXISTS=1
echo [2/4] Dung service %SERVICE_NAME% tren %SERVER% ...
sc.exe \\%SERVER% stop %SERVICE_NAME% >nul 2>&1
set STOP_RC=%errorlevel%
if %STOP_RC%==0 (
  timeout /t 3 /nobreak >nul
) else if %STOP_RC%==1060 (
  set SERVICE_EXISTS=0
  echo       Service chua duoc dang ky tren %SERVER% - se copy file truoc, dang ky service sau.
) else if %STOP_RC%==1062 (
  echo       Service dang o trang thai da dung san.
) else (
  echo [LOI] Khong dung duoc service tren %SERVER% ^(ma loi %STOP_RC%^).
  echo       Kiem tra: cmdkey /list ^(da luu quyen dang nhap chua^), hoac thu "sc.exe \\%SERVER% query %SERVICE_NAME%" tay.
  exit /b 1
)

echo [3/4] Copy %SRC% -^> %DEST% (giu lai .env, logs\, approval\, iis\ tren server) ...
robocopy "%SRC%" "%DEST%" /MIR /XD "%DEST%\logs" "%DEST%\approval" "%DEST%\iis" /XF "%DEST%\.env" /Z /R:3 /W:5 /NFL /NDL
set ROBOCOPY_RC=%errorlevel%
if %ROBOCOPY_RC% geq 8 (
  echo [LOI] Robocopy that bai ^(exit code %ROBOCOPY_RC%^) - khoi dong lai service bang file cu roi dung lai de kiem tra.
  if %SERVICE_EXISTS%==1 sc.exe \\%SERVER% start %SERVICE_NAME%
  exit /b 1
)

if %SERVICE_EXISTS%==0 (
  echo.
  echo Da copy file xong. Service chua ton tai - RDP vao %SERVER%, tao %DEST%\.env roi chay scripts\setup-service.cmd ^(sua APP_DIR cho dung^) de dang ky va khoi dong lan dau.
  goto :done
)

echo [4/4] Khoi dong lai service %SERVICE_NAME% tren %SERVER% ...
sc.exe \\%SERVER% start %SERVICE_NAME%
if errorlevel 1 (
  echo [LOI] Start service that bai - dang nhap RDP vao %SERVER% kiem tra "sc query %SERVICE_NAME%" va log %DEST%\logs\stderr.log
  exit /b 1
)

echo.
echo Deploy xong.
:done

endlocal
