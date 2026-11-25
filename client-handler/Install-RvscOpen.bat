@echo off
rem Cai trinh mo tep rvsc-open:// cho nguoi dung hien tai (bam dup de chay, khong can quyen admin).
rem Can de cung thu muc voi RvscOpen.ps1 va Install-RvscOpen.ps1.
setlocal
if not exist "%~dp0RvscOpen.ps1" (
  echo [LOI] Khong thay RvscOpen.ps1 canh file nay. Hay chep ca thu muc client-handler ve may roi chay lai.
  pause
  exit /b 1
)
echo Dang cai dat trinh mo tep rvsc-open:// ...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-RvscOpen.ps1"
if errorlevel 1 (
  echo.
  echo [LOI] Cai dat khong thanh cong. Hay chup man hinh nay gui bo phan IT.
) else (
  echo.
  echo [XONG] Da cai dat. Mo lai trinh duyet roi bam ten tep dinh kem tren web de thu.
)
pause
