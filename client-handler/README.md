# Trình mở tệp `rvsc-open://` (cài trên máy client)

Bấm tên tệp đính kèm trên web → tệp mở **trên máy của người bấm** bằng ứng dụng mặc định của Windows.
Ứng dụng web **không chạy lệnh nào trên máy chủ Next.js**; trình duyệt chỉ gọi giao thức `rvsc-open://`, Windows chuyển cho `RvscOpen.ps1` trên máy client.

クライアント PC 上でファイルを開くためのカスタムプロトコル `rvsc-open://` のハンドラーです。

```
Nút trên web ─► rvsc-open://<method>/?path=<UNC mã hóa UTF-8>
            ─► HKCU\Software\Classes\rvsc-open  ─► RvscOpen.ps1
            ─► kiểm tra quy tắc ─► cmd.exe /d /s /c "start "" "<UNC>""   (hoặc explorer)
```

## Thành phần

| File | Vai trò |
|---|---|
| `RvscOpen.ps1` | Trình xử lý (Windows PowerShell 5.1, UTF-8 **có BOM**) |
| `Install-RvscOpen.ps1` | Cài cho người dùng hiện tại (HKCU, không cần admin, chạy lại được) |
| `Uninstall-RvscOpen.ps1` | Gỡ |
| `../config/open-rules.json` | Quy tắc thu hẹp, phục vụ qua `GET /api/open-config` |

Phía web: `components/OpenFileButton.tsx`, `lib/rvscOpen.ts`, `lib/openRules.ts`, `app/api/open-config/route.ts`, `app/(app)/open-guide/page.tsx` (hướng dẫn cho người dùng).

## Phương thức (commondir, viết cứng trong `RvscOpen.ps1`)

| method | lệnh |
|---|---|
| `open` | `start ""` (tệp, bằng ứng dụng mặc định) |
| `folder` | `explorer` (thư mục) |

Cấu hình từ mạng **không** thêm được method hay đổi lệnh; chỉ có thể tắt bớt.

## Quy tắc bảo mật

Mọi trang web đều có thể gọi `rvsc-open://`, nên script tự kiểm tra:

- **Quy tắc nền (luôn áp dụng, cấu hình không nới được):** method có trong commondir; đường dẫn là UNC `\\server\share\...` (từ chối `C:\`, `file://`, `\\?\`, `\\.\`, đường dẫn tương đối); từ chối ký tự `" & | < > ^ % ! :` và ký tự điều khiển; chuẩn hóa bằng `GetFullPath` (`..` không thoát được khỏi share / thư mục cho phép); chặn đuôi thực thi và tệp macro (`.exe .bat .cmd .ps1 .vbs .js .msi .lnk .url .hta .reg .jar … .docm .xlsm .pptm …`); tệp (`open`) hoặc thư mục (`folder`) phải tồn tại.
- **Quy tắc mở rộng (từ `ConfigUrl`, chỉ thu hẹp):**

```json
{ "version": 1, "enabledMethods": ["open", "folder"], "allowedRoots": [], "deniedRoots": [], "blockedExtensions": [] }
```

  `allowedRoots` rỗng = mọi UNC được phép; có giá trị = đường dẫn phải nằm dưới một root (so sánh không phân biệt hoa thường). `deniedRoots` ưu tiên hơn. Config không tải được / sai schema / có root không phải UNC → dùng quy tắc nền + mặc định (vẫn mở được).
- Đường dẫn được đưa cho `cmd.exe` sau khi đã loại các ký tự `" & | < > ^ % !`, nên không có command injection. `%1` được truyền sau `-File <script>` nên các tham số thừa chỉ thành đối số của script, không thành tùy chọn PowerShell.

> **Khuyến nghị:** giai đoạn đầu `allowedRoots` để rỗng theo yêu cầu, nhưng khi biết UNC thật hãy đặt, ví dụ `["\\\\172.20.123.22\\common\\"]`. Nếu không, trang web nào cũng khiến máy client truy cập một share bất kỳ (kể cả máy lạ), làm lộ thông tin xác thực mạng (NTLM) của người dùng.

## Cài đặt thủ công cho một máy (lần đầu)

1. Chép **cả thư mục `client-handler\`** về máy client (cần `RvscOpen.ps1` và `Install-RvscOpen.ps1` cùng thư mục với file `.bat`).
2. Bấm đúp **`Install-RvscOpen.bat`**. Không cần quyền admin, chỉ cài cho người dùng đang đăng nhập, chạy lại nhiều lần được.
3. Mở lại trình duyệt rồi bấm tên tệp đính kèm trên web. Lần đầu trình duyệt có thể hỏi "Mở ứng dụng?": chọn cho phép.
4. Gỡ: bấm đúp **`Uninstall-RvscOpen.bat`**.

Hai file `.bat` chỉ gọi `powershell.exe -ExecutionPolicy Bypass -File ...` tương ứng (nên không bị chặn bởi chính sách chạy script), và hiện kết quả [XONG] hoặc [LOI].

## Cài đặt qua GPO (theo người dùng, HKCU)

1. Đặt thư mục `client-handler\` (ít nhất `RvscOpen.ps1` + `Install-RvscOpen.ps1`) ở nơi mọi người đọc được, ví dụ `\\server\netlogon\RvscOpen\`.
2. **User Configuration → Policies → Windows Settings → Scripts → Logon**: thêm script PowerShell `Install-RvscOpen.ps1` (chạy lại mỗi lần đăng nhập nên cập nhật script tự động).
3. **User Configuration → Preferences → Windows Settings → Registry** (hoặc Administrative Templates tự tạo) ghi:
   - Khóa `HKCU\Software\Policies\RVSC\RvscOpen`, giá trị `ConfigUrl` (REG_SZ):
     - Dev: `http://localhost:3001/api/open-config`
     - Triển khai: `https://<domain-web>/api/open-config` (chỉ đổi giá trị này). Có thể là đường dẫn UNC tới tệp JSON.
   - Khóa `Policies` người dùng thường không sửa được (đã thử trên máy dev: ghi vào khóa này bị từ chối với tài khoản thường), nên chỉ GPO / admin ghi được. Vì vậy `Install-RvscOpen.ps1 -ConfigUrl` chỉ để thử khi đang có quyền.
4. Installer chọn lệnh đăng ký theo build Windows:
   - Build **≥ 22000**: `conhost.exe --headless powershell.exe … -File "…\RvscOpen.ps1" "%1"` (không hiện cửa sổ).
   - Build thấp hơn: `powershell.exe … -WindowStyle Hidden -File …` (có thể nháy cửa sổ rất nhanh).
   - **Chưa xác minh được** build thấp nhất hỗ trợ `conhost --headless`: tìm kiếm chỉ cho thấy đây là cờ không có tài liệu chính thức, có phản hồi nói Windows 10 và 11 hiện còn hỗ trợ đều có, nhưng không có số build cụ thể. Nên ngưỡng 22000 là ngưỡng an toàn mặc định; nếu máy Windows 10 của bạn chạy được, hạ `$HeadlessMinBuild` trong `Install-RvscOpen.ps1`. Đã thử thật chỉ trên Windows 11 build 26200.

Cấu hình web: đặt `FILE_OPEN_BASE` (file `.env`) là đường dẫn UNC tương ứng với thư mục lưu tệp (`UPLOAD_DIR`), ví dụ `\\172.20.123.22\common\申請書`. Chưa đặt thì dùng chính `UPLOAD_DIR` (đường dẫn ổ cục bộ như `C:\...` sẽ bị trình xử lý từ chối: "chỉ mở được đường dẫn mạng"). Máy chủ và máy client phải cùng thấy thư mục này qua đường dẫn UNC đó.

## Chính sách trình duyệt (bỏ hộp thoại "Mở ứng dụng?")

- **Edge và Chrome** — chính sách `AutoLaunchProtocolsFromOrigins` (cùng định dạng cho cả hai; đặt origin của web, không dùng `*`):

  ```json
  [{ "protocol": "rvsc-open", "allowed_origins": ["http://localhost:3001", "https://<origin production>"] }]
  ```

  Registry (Edge): `HKLM\SOFTWARE\Policies\Microsoft\Edge\AutoLaunchProtocolsFromOrigins`; Chrome: `HKLM\SOFTWARE\Policies\Google\Chrome\AutoLaunchProtocolsFromOrigins`; giá trị là chuỗi JSON ở trên (chính sách trình duyệt thường là cấp máy, cần GPO Computer Configuration hoặc template ADMX).
- **Firefox** — **chưa kiểm chứng**, máy dev không cài Firefox. Firefox không có chính sách cho phép tự mở giao thức theo từng origin tương đương Edge/Chrome. Lần đầu bấm, Firefox hỏi chọn ứng dụng và có ô "Luôn dùng lựa chọn này" (người dùng tự chọn). IT có thể thử chính sách `Handlers` trong `policies.json` hoặc `network.protocol-handler.external.rvsc-open`, nhưng các cách này áp dụng cho mọi trang chứ không riêng origin của web; cần tự kiểm tra trên phiên bản Firefox đang dùng.

## Thử thủ công (Win+R)

Sau khi cài, mở Win+R và nhập (ví dụ `\\172.20.123.22\common\申請書\test-file.xlsx`):

```
rvsc-open://open/?path=%5C%5C172.20.123.22%5Ccommon%5C%E7%94%B3%E8%AB%8B%E6%9B%B8%5Ctest-file.xlsx
rvsc-open://folder/?path=%5C%5C172.20.123.22%5Ccommon%5C%E7%94%B3%E8%AB%8B%E6%9B%B8
```

Tạo liên kết từ đường dẫn: trong trình duyệt gõ `encodeURIComponent('\\\\172.20.123.22\\common\\...')`. Sai method / không phải UNC / ký tự cấm / đuôi bị chặn / tệp không tồn tại đều cho hộp thoại báo lỗi song ngữ Việt + Nhật.

## Giới hạn cần biết

- Phát hiện "chưa cài trình xử lý" ở nút bấm chỉ là **ước đoán** (nếu sau 2 giây trang không mất focus thì hiện hướng dẫn); có thể báo nhầm khi người dùng chuyển cửa sổ rất nhanh hoặc trình duyệt không làm trang mất focus.
- Chỉ Windows. Máy client phải có quyền đọc share và ứng dụng mặc định cho đuôi tệp.
- `%`, `&`, `!`, `^`, `"`, `:` bị cấm trong đường dẫn, nên tệp có các ký tự này trong tên không mở được.
- Truy cập một UNC không tồn tại / không đến được có thể chậm (chờ timeout của Windows) trước khi báo lỗi.
- Script không ghi log.
- Gỡ: chạy `Uninstall-RvscOpen.ps1` (khóa `Policies` do GPO quản lý nên không bị xóa).
