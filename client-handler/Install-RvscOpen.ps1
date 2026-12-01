# Install-RvscOpen.ps1 - Cai trinh xu ly rvsc-open:// cho NGUOI DUNG HIEN TAI (HKCU, khong can quyen admin)
# rvsc-open:// ハンドラーを現在のユーザーにインストールします (HKCU、管理者権限不要)
# Chay lai nhieu lan duoc (idempotent). Dung lam GPO User Logon Script.
# Luu file nay dang UTF-8 with BOM.
#
# -ConfigUrl: chi de thu o may dev. Khi trien khai, GPO Preferences ghi gia tri nay (xem README.md).

param(
    [string]$ConfigUrl
)

$ErrorActionPreference = 'Stop'

# Tu build nay tro len dung "conhost.exe --headless" de khong hien cua so (CHUA xac minh chinh thuc build thap nhat tren Windows 10, xem README)
$HeadlessMinBuild = 22000

$source = Join-Path $PSScriptRoot 'RvscOpen.ps1'
if (-not (Test-Path -LiteralPath $source)) { throw "Khong thay $source" }

$dir = Join-Path $env:LOCALAPPDATA 'RVSC\RvscOpen'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$target = Join-Path $dir 'RvscOpen.ps1'
Copy-Item -LiteralPath $source -Destination $target -Force

$build = [Environment]::OSVersion.Version.Build
$ps = 'powershell.exe -NoProfile -NonInteractive'
if ($build -ge $HeadlessMinBuild) {
    $cmd = 'conhost.exe --headless ' + $ps + ' -ExecutionPolicy Bypass -File "' + $target + '" "%1"'
} else {
    $cmd = $ps + ' -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $target + '" "%1"'
}

$root = 'HKCU:\Software\Classes\rvsc-open'
New-Item -Path $root -Force | Out-Null
Set-ItemProperty -Path $root -Name '(default)' -Value 'URL:RVSC Open Protocol'
Set-ItemProperty -Path $root -Name 'URL Protocol' -Value ''
New-Item -Path "$root\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path "$root\shell\open\command" -Name '(default)' -Value $cmd

if ($ConfigUrl) {
    # Khoa Policies thuong chi GPO / admin ghi duoc: nguoi dung thuong se bi tu choi (dung nhu thiet ke)
    try {
        $pol = 'HKCU:\Software\Policies\RVSC\RvscOpen'
        New-Item -Path $pol -Force -ErrorAction Stop | Out-Null
        Set-ItemProperty -Path $pol -Name 'ConfigUrl' -Value $ConfigUrl -ErrorAction Stop
    } catch {
        Write-Warning "Khong ghi duoc ConfigUrl vao HKCU\Software\Policies (can GPO hoac quyen cao hon): $($_.Exception.Message)"
    }
}

Write-Host "Da cai rvsc-open:// (Windows build $build)."
Write-Host "Lenh: $cmd"
