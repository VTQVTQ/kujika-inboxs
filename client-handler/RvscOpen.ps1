# RvscOpen.ps1 - Trinh xu ly giao thuc rvsc-open:// tren may client (Windows PowerShell 5.1)
# 開く処理: rvsc-open:// プロトコルのハンドラー (クライアント PC 上で動作)
#
# Dinh dang: rvsc-open://<method>/?path=<duong dan UNC ma hoa bang encodeURIComponent>
# Luu y bao mat: BAT KY trang web nao cung co the goi rvsc-open://, vi vay script tu kiem tra moi thu.
#  - commondir (method -> lenh cmd) viet cung o day, KHONG lay tu cau hinh tren mang.
#  - Quy tac nen (UNC, ky tu cam, duoi file thuc thi, ton tai) luon ap dung; cau hinh chi THU HEP them.
# Luu file nay dang UTF-8 with BOM de PowerShell 5.1 doc dung tieng Viet / tieng Nhat.

param([Parameter(Position = 0)][string]$Uri)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

# ---- commondir: method -> lenh cmd (KHONG doi tu ben ngoai) ----
$CommonDir = @{
    'open'   = 'start ""'
    'folder' = 'explorer'
}

# ---- Quy tac nen ----
$BlockedExtensions = @(
    '.exe', '.com', '.bat', '.cmd', '.ps1', '.psm1', '.psd1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh',
    '.msi', '.msp', '.mst', '.scr', '.pif', '.lnk', '.url', '.hta', '.cpl', '.reg', '.jar', '.appref-ms',
    '.application', '.gadget', '.inf', '.ins', '.isp', '.sct', '.shb', '.shs', '.msc', '.dll', '.sys', '.scf',
    '.docm', '.dotm', '.xlsm', '.xltm', '.xlam', '.pptm', '.potm', '.ppam', '.ppsm', '.sldm'
)
# Ky tu bi cam trong duong dan: " & | < > ^ % ! va ky tu dieu khien (gom xuong dong)
$ForbiddenChars = '["&|<>^%!:]|[\x00-\x1f\x7f]'

# ---- Thong bao loi song ngu Viet + Nhat ----
function Show-Error([string]$Vi, [string]$Ja, [string]$Detail) {
    $text = $Vi + "`r`n" + $Ja
    if ($Detail) { $text += "`r`n`r`n" + $Detail }
    [void][System.Windows.Forms.MessageBox]::Show($text, 'RVSC Open', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning)
    exit 1
}

# ---- Tach method va path tu URL (chap nhan co / khong co dau / thua, + hoac %20) ----
function Read-Request([string]$Raw) {
    if (-not $Raw) { return $null }
    $s = $Raw.Trim().Trim('"')
    if ($s -notmatch '^(?i)rvsc-open:') { return $null }
    $s = $s.Substring('rvsc-open:'.Length).TrimStart('/')
    $q = $s.IndexOf('?')
    if ($q -lt 0) { return $null }
    $method = $s.Substring(0, $q).Trim('/').ToLowerInvariant()
    $path = $null
    foreach ($pair in $s.Substring($q + 1).Split('&')) {
        $eq = $pair.IndexOf('=')
        if ($eq -gt 0 -and $pair.Substring(0, $eq) -eq 'path') {
            try { $path = [System.Uri]::UnescapeDataString($pair.Substring($eq + 1).Replace('+', ' ')) } catch { return $null }
            break
        }
    }
    if (-not $method -or -not $path) { return $null }
    return @{ Method = $method; Path = $path }
}

# ---- Tai cau hinh quy tac (loi / sai schema -> quy tac mac dinh, van cho mo theo quy tac nen) ----
function Get-StringList($Value) {
    if ($null -eq $Value) { return $null }
    $items = @($Value)
    foreach ($i in $items) { if ($i -isnot [string]) { return $null } }
    return , $items
}

function Get-Rules {
    $rules = @{ Enabled = @($CommonDir.Keys); Allowed = @(); Denied = @(); Extensions = @() }
    try {
        $url = (Get-ItemProperty -Path 'HKCU:\Software\Policies\RVSC\RvscOpen' -Name 'ConfigUrl' -ErrorAction Stop).ConfigUrl
        if (-not $url) { return $rules }
        if ($url -match '^(?i)https?://') {
            $cfg = Invoke-RestMethod -Uri $url -UseBasicParsing -TimeoutSec 3
        } else {
            $cfg = Get-Content -LiteralPath $url -Raw -Encoding UTF8 | ConvertFrom-Json
        }
        if ($cfg.version -ne 1) { return $rules }
        $enabled = Get-StringList $cfg.enabledMethods
        $allowed = Get-StringList $cfg.allowedRoots
        $denied = Get-StringList $cfg.deniedRoots
        $ext = Get-StringList $cfg.blockedExtensions
        if ($null -eq $enabled -or $null -eq $allowed -or $null -eq $denied -or $null -eq $ext) { return $rules }
        # Root phai la UNC; mot root sai -> coi ca cau hinh la sai schema (khong de root sai lam rong danh sach allowed)
        foreach ($r in @($allowed) + @($denied)) { if ($r -notmatch '^\\\\[^\\/?*:]+\\[^\\/?*:]') { return $rules } }
        # Chi duoc thu hep: method ngoai commondir bi bo qua
        $rules.Enabled = @($enabled | ForEach-Object { $_.ToLowerInvariant() } | Where-Object { $CommonDir.ContainsKey($_) })
        $rules.Allowed = @($allowed | ForEach-Object { $_.TrimEnd('\') + '\' })
        $rules.Denied = @($denied | ForEach-Object { $_.TrimEnd('\') + '\' })
        $rules.Extensions = @($ext | ForEach-Object { '.' + $_.TrimStart('.').ToLowerInvariant() })
    } catch {
        return @{ Enabled = @($CommonDir.Keys); Allowed = @(); Denied = @(); Extensions = @() }
    }
    return $rules
}

function Test-UnderRoot([string]$Path, [string[]]$Roots) {
    $p = $Path.TrimEnd('\') + '\'
    foreach ($r in $Roots) { if ($p.StartsWith($r, [System.StringComparison]::OrdinalIgnoreCase)) { return $true } }
    return $false
}

# ================= Chay =================
$req = Read-Request $Uri
if (-not $req) {
    Show-Error 'Liên kết không hợp lệ (thiếu phương thức hoặc đường dẫn).' 'リンクが正しくありません(操作またはパスがありません)。' $Uri
}
$method = $req.Method
$raw = $req.Path

if (-not $CommonDir.ContainsKey($method)) {
    Show-Error "Phương thức không hợp lệ: $method" "無効な操作です: $method" $null
}

$rules = Get-Rules
if ($rules.Enabled -notcontains $method) {
    Show-Error "Phương thức chưa được bật: $method" "この操作は有効化されていません: $method" $null
}

# Chi nhan UNC \\server\share\... (chan C:\, file://, \\?\, \\.\, duong dan tuong doi)
if ($raw -notmatch '^\\\\[^\\/?*:.][^\\/?*:]*\\[^\\/?*:]' ) {
    Show-Error 'Chỉ mở được đường dẫn mạng dạng \\máy-chủ\thư-mục\...' 'ネットワークパス (\\サーバー\共有\...) のみ開けます。' $raw
}
if ($raw -match $ForbiddenChars) {
    Show-Error 'Đường dẫn chứa ký tự không được phép (" & | < > ^ % ! :).' 'パスに使用できない文字が含まれています (" & | < > ^ % ! :)。' $raw
}

# Chuan hoa roi kiem tra lai (".." khong the thoat khoi thu muc cho phep)
try { $path = [System.IO.Path]::GetFullPath($raw) } catch {
    Show-Error 'Đường dẫn không hợp lệ.' 'パスが正しくありません。' $raw
}
if ($path -notmatch '^\\\\[^\\/?*:.][^\\/?*:]*\\[^\\/?*:]' -or $path -match $ForbiddenChars) {
    Show-Error 'Đường dẫn không hợp lệ.' 'パスが正しくありません。' $raw
}
$path = $path.TrimEnd('\')

if ($method -eq 'open') {
    $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
    if ($BlockedExtensions -contains $ext -or $rules.Extensions -contains $ext) {
        Show-Error "Không được phép mở loại tệp này ($ext)." "このファイル形式は開けません ($ext)。" $path
    }
}

if (Test-UnderRoot $path $rules.Denied) {
    Show-Error 'Đường dẫn nằm trong thư mục bị chặn.' 'このパスはブロックされているフォルダーにあります。' $path
}
if ($rules.Allowed.Count -gt 0 -and -not (Test-UnderRoot $path $rules.Allowed)) {
    Show-Error 'Đường dẫn nằm ngoài các thư mục được phép.' 'このパスは許可されたフォルダーの外にあります。' $path
}

$kind = if ($method -eq 'folder') { 'Container' } else { 'Leaf' }
$exists = $false
try { $exists = Test-Path -LiteralPath $path -PathType $kind } catch { $exists = $false }
if (-not $exists) {
    Show-Error 'Không tìm thấy tệp/thư mục hoặc không có quyền truy cập.' 'ファイル/フォルダーが見つからないか、アクセス権限がありません。' $path
}

# Khong chay qua shell voi du lieu nguoi dung o dang tuy y: duong dan da qua kiem tra o tren (khong co " & | < > ^ % !)
try {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = Join-Path $env:SystemRoot 'System32\cmd.exe'
    $psi.Arguments = '/d /s /c "' + $CommonDir[$method] + ' "' + $path + '""'
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $proc = [System.Diagnostics.Process]::Start($psi)
    if ($method -eq 'open') {
        if (-not $proc.WaitForExit(15000)) { exit 0 }
        if ($proc.ExitCode -ne 0) { throw "cmd exit code $($proc.ExitCode)" }
    }
} catch {
    Show-Error 'Không mở được tệp bằng ứng dụng mặc định.' '既定のアプリでファイルを開けませんでした。' ($path + "`r`n" + $_.Exception.Message)
}
exit 0
