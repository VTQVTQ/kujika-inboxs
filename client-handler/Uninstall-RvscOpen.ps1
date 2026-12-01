# Uninstall-RvscOpen.ps1 - Go trinh xu ly rvsc-open:// cua nguoi dung hien tai (HKCU)
# rvsc-open:// ハンドラーを削除します
# Luu file nay dang UTF-8 with BOM.

$ErrorActionPreference = 'Stop'

Remove-Item -Path 'HKCU:\Software\Classes\rvsc-open' -Recurse -Force -ErrorAction SilentlyContinue
# Khoa Policies do GPO quan ly nen khong xoa o day
$dir = Join-Path $env:LOCALAPPDATA 'RVSC\RvscOpen'
if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }

Write-Host 'Da go rvsc-open://.'
