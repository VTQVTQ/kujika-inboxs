@echo off
rem Go trinh mo tep rvsc-open:// cua nguoi dung hien tai (bam dup de chay, khong can quyen admin).
setlocal
if not exist "%~dp0Uninstall-RvscOpen.ps1" (
  echo [LOI] Khong thay Uninstall-RvscOpen.ps1 canh file nay.
  pause
  exit /b 1
)
echo Dang go trinh mo tep rvsc-open:// ...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Uninstall-RvscOpen.ps1"
if errorlevel 1 (
  echo.
  echo [LOI] Go cai dat khong thanh cong.
) else (
  echo.
  echo [XONG] Da go cai dat.
)
pause
