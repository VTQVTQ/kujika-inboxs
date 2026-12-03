# Tệp đính kèm (添付ファイル) và mở tệp trên máy client — ghi chú bàn giao

Tài liệu cho một phiên Claude Code khác (hoặc người) cần hiểu phần **tải tệp lên** và **mở tệp bằng đường dẫn** đã làm ở dự án này.
Trạng thái: các thay đổi **chưa commit** (xem `git status`). Phạm vi: **chỉ đề nghị tạo từ trang "Đề nghị của tôi" / Tạo đề nghị** (hệ thống nguồn `portal`), không đụng `/api/v1` và hợp đồng với các hệ thống nguồn khác.

Dự án: Next.js 15 App Router, next-intl (vi mặc định, ja), Drizzle + PostgreSQL, cổng **9007**. ESLint có `react/jsx-no-literals`: chuỗi hiển thị trong JSX phải đi qua `messages/vi.json`, `messages/ja.json` hoặc hằng số.

## 1. Yêu cầu nghiệp vụ đã chốt

- Sau khi xử lý 申請, các màn hình liên quan hiển thị **đường dẫn đầy đủ và tên tệp** của 添付ファイル.
- Tệp **tải lên máy chủ**; database **chỉ lưu tên + đường dẫn** (không lưu nội dung).
- Chỉ **1 tệp** mỗi đề nghị, tối đa **10 MB**. Có nút **Xóa tệp** trong popup Tạo đề nghị. Chặn đuôi thực thi (xem mục 3) và tệp **không có đuôi**.
- Bấm tên tệp thì **mở tệp trên máy của người bấm** bằng ứng dụng mặc định (Word, Excel, PDF…), qua đường dẫn mạng nội bộ (UNC).
- Phân quyền theo luồng phê duyệt (người trong luồng + tạm thời người gửi): hiện **chỉ áp dụng ở trang web** (xem mục 7).

## 2. Kiến trúc tổng quan

```
Form (ShinseiForm)  ──FormData──►  submitShinseiAction (lib/actions.ts)
                                      │ kiểm tra 10 tệp / 10 MB
                                      ▼
                                saveUploads (lib/portal-files.ts)  ──► UPLOAD_DIR\<yyyymm>\<uuid>\<tên tệp>
                                      ▼
                                createPortalRequest (lib/portal.ts)  ──► portal_requests.files = [{name, path, size}]

Hiển thị:  fileViews() ─► { name, fullPath, openable } ─► FileList ─► OpenFileButton
Mở tệp:    click ─► rvsc-open://open/?path=<UNC mã hóa> ─► Windows ─► RvscOpen.ps1 (máy client) ─► start "" "<UNC>"
```

**Ứng dụng web không chạy lệnh nào trên máy chủ.** (Đã loại hướng "API `/api/open-file.json` chạy `child_process` trên server" vì file sẽ mở trên máy chủ chứ không phải máy người bấm. Cũng không có route tải tệp.)

## 3. Lưu tệp (phía máy chủ)

| File | Nội dung |
|---|---|
| `lib/portal-files.ts` (server-only) | `saveUploads(File[])`, `removeUploads`, `fileViews(row)` |
| `lib/portal-upload-rules.ts` (client-safe) | `MAX_FILES = 1`, `MAX_FILE_BYTES = 10 MB`, `BLOCKED_EXTENSIONS` (.exe .com .scr .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .hta .msi .msp .lnk .url .jar .py .application), `fileRejection(name)` → "blocked" / "noExt" / null (không phân biệt hoa thường, bỏ dấu chấm/cách ở cuối, xét đuôi cuối cùng) |
| `lib/actions.ts` | `submitShinseiAction(form: FormData)`: field `data` = JSON `{subject, detail, priority, route}`, field `files` = các `File`. Kiểm tra số lượng/dung lượng/đuôi (từ chối trước khi ghi tệp), lưu tệp, tạo đề nghị; lỗi thì xóa tệp đã ghi |
| `lib/actions.ts` | `getDetailAction(id)` trả thêm `files: PortalFileView[]` nếu việc thuộc hệ thống `portal` (hiển thị cho người duyệt) |
| `db/schema.ts` | `PortalFile = {name, path, size}`; cột `portal_requests.files` là `(string \| PortalFile)[]` |
| `next.config.ts` | `experimental.serverActions.bodySizeLimit = "12mb"` (1 tệp 10 MB + dữ liệu form; kiểm tra chính xác ở server) |

- Đường dẫn lưu trong DB là **tương đối** (`202611/<uuid>/<tên tệp>`), tên tệp đã làm sạch (bỏ thư mục, ký tự điều khiển, `<>:"|?*`). Hai tệp trùng tên trong một lần gửi được thêm số thứ tự.
- **Không cần migration**: `files` vốn là jsonb. Bản ghi cũ lưu **chuỗi (chỉ tên tệp)** vẫn đọc được: hiển thị tên, `openable: false`, không có nút mở.
- `UPLOAD_DIR`: thư mục gốc lưu tệp; mặc định `./uploads` (đã thêm `/uploads/` vào `.gitignore`).
- `FILE_OPEN_BASE`: đường dẫn **UNC hiển thị và dùng để mở** trên máy client, tương ứng cùng thư mục với `UPLOAD_DIR`. Chưa đặt thì dùng chính `UPLOAD_DIR`. Cả hai nên đặt cùng giá trị khi lưu thẳng lên share.
- Cấu hình hiện dùng ở máy dev (`.env`, không commit):
  `UPLOAD_DIR=\\FS000760W11E\share\申請書` và `FILE_OPEN_BASE=\\FS000760W11E\share\申請書`.
  Đã thử ghi/đọc tệp tên có dấu cách + thư mục tiếng Nhật qua UNC này: thành công (tài khoản chạy server phải có quyền ghi vào share).

## 4. Hiển thị

- `lib/portal-state.ts`: `PortalFileView = { name, fullPath, openable }` (client-safe).
- `components/MyRequestRows.tsx`: export `FileList` (tên tệp là nút mở nếu `openable`, kèm `fullPath` bên dưới), dùng trong hộp thoại "Đề nghị của tôi".
- `components/InboxViewDialog.tsx`: hộp thoại người duyệt hiển thị `FileList` khi `detail.files` có dữ liệu.
- `app/(app)/tao-de-nghi/page.tsx`: tách `files` khỏi dòng trước khi gửi xuống client (`fileViews` tính ở server, client không nhận đường dẫn tương đối).
- `components/ShinseiForm.tsx`: `file: File | null`, chọn tệp là kiểm tra đuôi/dung lượng ngay (sai thì báo và bỏ chọn), có nút **Xóa tệp** (đặt lại cả `input.value`), gửi `FormData`. Đề nghị cũ nhiều tệp vẫn hiển thị bình thường.
- Chuỗi dịch: `shinsei.filesTooMany`, `shinsei.fileTooBig`, `shinsei.fileBlocked`, `shinsei.fileNoExt`, `shinsei.fields.fileClear`, `shinsei.fields.filesHelp`, namespace `openFile.*`, `openGuide.*`.

## 5. Mở tệp trên máy client (`rvsc-open://`)

Web (client-safe/ server):

| File | Vai trò |
|---|---|
| `lib/rvscOpen.ts` | `OpenMethod = "open" \| "folder"`, `buildOpenUrl(method, link)` = `rvsc-open://<method>/?path=<encodeURIComponent(link)>`, `OPEN_GUIDE_PATH` |
| `components/OpenFileButton.tsx` | Nút: gán `window.location.href = buildOpenUrl(...)`. Nếu sau **2 giây** trang không mất focus (`blur`/`visibilitychange`) thì hiện gợi ý "chưa cài" + link `/open-guide` (chỉ là **ước đoán**) |
| `app/(app)/open-guide/page.tsx` | Trang hướng dẫn cài (vi/ja) |
| `lib/openRules.ts` (server-only) | `getOpenRules()` đọc `config/open-rules.json` mỗi lần gọi; sai/thiếu thì dùng mặc định |
| `config/open-rules.json` | Quy tắc thu hẹp: `enabledMethods`, `allowedRoots`, `deniedRoots`, `blockedExtensions` |
| `app/api/open-config/route.ts` | `GET` trả quy tắc, **công khai**, `no-store` |
| `middleware.ts` | Thêm `/api/open-config` vào danh sách bỏ qua xác thực (handler PowerShell không có danh tính AD) |

Máy client (`client-handler/`, xem `client-handler/README.md` — đây là tài liệu chi tiết về cài đặt, GPO, chính sách trình duyệt):

- `RvscOpen.ps1` (Windows PowerShell 5.1, **UTF-8 có BOM**): tách `method` và `path`; **commondir viết cứng** `open → start ""`, `folder → explorer`; tải `ConfigUrl` (từ `HKCU\Software\Policies\RVSC\RvscOpen`, http(s) hoặc UNC tới JSON; lỗi thì dùng mặc định); kiểm tra; chạy `cmd.exe /d /s /c "<lệnh> "<UNC>""` không hiện cửa sổ; lỗi hiện MessageBox song ngữ Việt + Nhật.
- `Install-RvscOpen.ps1` / `Uninstall-RvscOpen.ps1` (UTF-8 BOM): đăng ký `HKCU\Software\Classes\rvsc-open`, copy script vào `%LOCALAPPDATA%\RVSC\RvscOpen\`. Build ≥ 22000 dùng `conhost.exe --headless`, thấp hơn dùng `-WindowStyle Hidden`.
- `Install-RvscOpen.bat` / `Uninstall-RvscOpen.bat`: bấm đúp để cài/gỡ (gọi `powershell -ExecutionPolicy Bypass -File ...`; thông báo tiếng Việt không dấu vì cmd dễ lỗi font).

### Quy tắc bảo mật của handler (quan trọng, đừng nới lỏng)

Mọi website đều có thể gọi `rvsc-open://`, nên script tự kiểm tra:

- **Nền, luôn áp dụng:** method có trong commondir; chỉ nhận **UNC** `\\server\share\...` (từ chối `C:\`, `file://`, `\\?\`, `\\.\`, tương đối); từ chối `" & | < > ^ % ! :` và ký tự điều khiển; `GetFullPath` rồi kiểm tra lại (`..` bị Windows kéo về trong share, không thoát được); chặn đuôi thực thi và macro (`.exe .bat .cmd .ps1 .vbs .js .msi .lnk .url .hta .reg .jar … .docm .xlsm .pptm …`); tệp/thư mục phải tồn tại.
- **Cấu hình (chỉ thu hẹp):** method lạ trong config bị bỏ qua; root không phải UNC → coi cả config sai schema → dùng mặc định.
- `commondir` không lấy từ mạng để server bị chiếm quyền cũng không chèn được lệnh. `%1` truyền sau `-File <script>` nên tham số thừa không thành tùy chọn PowerShell.

## 6. Việc đã kiểm tra, việc chưa kiểm tra

**Đã chạy thật (trên Windows 11 build 26200):**
- `npx tsc --noEmit` và `npx eslint .`: không lỗi (sau các thay đổi).
- Lưu tệp qua `saveUploads` lên share UNC; `fileViews` ra đường dẫn UNC đúng.
- Cài/gỡ bằng `.ps1` và `.bat`; gọi `rvsc-open://` qua Windows → handler chạy, không thấy cửa sổ console; mở tệp trên **UNC thật** thành công (Notepad mở).
- Các trường hợp bị từ chối (method lạ, `C:\`, `file://`, `\\?\`, `\\.\`, tương đối, 8 ký tự cấm, `.exe/.bat/.lnk/.xlsm`, `deniedRoots`, `allowedRoots`, `enabledMethods`, config sai schema/server tắt/nới lỏng, tệp không tồn tại), thử bằng bản sao handler in lỗi ra màn hình thay vì MessageBox.
- `GET /api/open-config` không cần đăng nhập, `GET /open-guide` trả 200 (vi và ja).

**Chưa kiểm chứng:**
- Gửi một đề nghị mới kèm tệp **qua giao diện trình duyệt** (Server Action + FormData), và bấm `OpenFileButton` thật trên trình duyệt (kể cả gợi ý "chưa cài" sau 2 giây).
- Edge/Chrome/Firefox (máy dev không có Firefox); chính sách `AutoLaunchProtocolsFromOrigins`; `policies.json` của Firefox; GPO.
- Ngưỡng Windows hỗ trợ `conhost --headless` (chưa xác minh được; dùng 22000 làm mặc định; chưa thử Windows 10).
- Triển khai IIS / tài khoản dịch vụ ghi vào share; hộp thoại xác nhận của trình duyệt ở lần bấm đầu tiên.

## 7. Hạn chế và việc còn lại

- **Phân quyền chưa áp ở mức tệp:** "chỉ người trong luồng phê duyệt (và người gửi) mở được" chỉ được thể hiện ở **trang web** (chỉ họ thấy đề nghị/đường dẫn). Ai có quyền đọc share mạng đều mở được tệp bằng UNC. ACL của share hiện cho `Everyone` đọc/ghi. Muốn chặt hơn phải giới hạn quyền ở share/NTFS.
- **`allowedRoots` đang rỗng** theo yêu cầu (mọi UNC được phép) → trang web nào cũng có thể khiến máy client truy cập một share bất kỳ, làm lộ thông tin xác thực mạng (NTLM). Nên đặt `allowedRoots` về UNC nội bộ ngay khi chốt đường dẫn.
- Tệp trong DB là đường dẫn **tương đối**: đổi `UPLOAD_DIR`/`FILE_OPEN_BASE` thì phải **chép tệp cũ sang thư mục mới** giữ nguyên `yyyymm\<uuid>\`. Đề nghị cũ nằm ở `uploads` cục bộ (trước khi chuyển lên share) sẽ báo không tìm thấy tệp cho đến khi chép sang.
- `%`, `&`, `!`, `^`, `"`, `:` bị cấm trong đường dẫn: tên tệp có các ký tự này không mở được qua handler (vẫn lưu được trên server).
- Chỉ Windows; mỗi máy client phải cài `rvsc-open://` (GPO User Logon Script hoặc bấm đúp `Install-RvscOpen.bat`) và có quyền đọc share.
- `HKCU\Software\Policies\...` không ghi được bằng tài khoản thường (đúng thiết kế: chỉ GPO/admin); vì vậy `ConfigUrl` không đặt được khi chạy installer thường (installer chỉ cảnh báo). Không có `ConfigUrl` thì handler dùng quy tắc nền + mặc định (vẫn mở được).
- Danh sách đuôi chặn khi upload (19 đuôi) hẹp hơn danh sách của handler `RvscOpen.ps1` (thêm `.docm .xlsm .reg .dll …`): tệp macro vẫn upload được nhưng bấm mở trên máy client sẽ báo lỗi. Cố ý để hai danh sách độc lập.
- Chưa có route/chức năng tải tệp về hay xem trước trong trình duyệt (cố ý bỏ).

## 8. Lưu ý khi làm việc trong repo (kinh nghiệm từ phiên trước)

- **Windows + Git Bash:** heredoc có nhiều dấu nháy lồng nhau hay lỗi parse; `\\` bị nuốt khi truyền qua shell (đã làm hỏng dòng `.env` một lần). Với chuỗi có `\` hoặc UNC, dùng công cụ Write/Edit hoặc script `node` thay vì `printf`/`echo`. `python` là stub của Store, dùng `py -3`.
- Nhiều file dùng **CRLF** (script sửa file cần giữ nguyên dòng cuối). `.ps1` phải có **BOM**; sau khi sửa kiểm tra lại 3 byte đầu `EF BB BF`.
- `npx tsx --conditions=react-server --env-file=.env <script>.ts` chạy được module `server-only` để thử nhanh (dọn script và dữ liệu thử sau khi dùng).
- Sửa `next.config.ts` hoặc `.env` cần **khởi động lại** cổng 9007 (tắt tiến trình đang `LISTENING`, rồi `npm run dev`).
- Một lần thư mục dự án bị đưa về bản cũ (mất mã đính kèm, thư mục tệp trên đĩa) trong khi database vẫn có dữ liệu định dạng mới → lỗi hiển thị ở "Đề nghị của tôi". Nếu thấy `git status` sạch bất thường, kiểm tra nhánh `main` có lệch `origin/main`, và đừng `reset --hard`/`pull` khi còn thay đổi chưa commit.
- Trên máy dev đã cài thật `rvsc-open://` vào `HKCU` (gỡ bằng `Uninstall-RvscOpen.bat`).
