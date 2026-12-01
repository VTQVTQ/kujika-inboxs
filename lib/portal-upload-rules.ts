/** Quy tắc tệp đính kèm của đề nghị tạo từ trang Tạo đề nghị. Dùng chung cho form (báo lỗi sớm) và server (kiểm tra thật). */
export const MAX_FILES = 1;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Đuôi bị chặn: các định dạng có thể bị lợi dụng để chạy lệnh / mã trên hệ thống */
export const BLOCKED_EXTENSIONS: readonly string[] = [
  ".exe", ".com", ".scr", ".bat", ".cmd", ".ps1", ".vbs", ".vbe", ".js", ".jse",
  ".wsf", ".hta", ".msi", ".msp", ".lnk", ".url", ".jar", ".py", ".application",
];

/**
 * Lý do tệp bị từ chối theo tên: "blocked" = đuôi bị chặn, "noExt" = không có đuôi (không xác định được loại tệp); null = được phép.
 * Không phân biệt hoa thường; bỏ dấu chấm / dấu cách ở cuối (Windows bỏ chúng khi đặt tên: "a.exe." vẫn là "a.exe").
 */
export function fileRejection(name: string): "blocked" | "noExt" | null {
  const base = name.replace(/\\/g, "/").split("/").pop()!.replace(/[. ]+$/, "").toLowerCase();
  const dot = base.lastIndexOf(".");
  // Tên bắt đầu bằng "." (ví dụ ".bashrc") hoặc không có dấu "." thì không có đuôi
  if (dot <= 0) return "noExt";
  return BLOCKED_EXTENSIONS.includes(base.slice(dot)) ? "blocked" : null;
}
