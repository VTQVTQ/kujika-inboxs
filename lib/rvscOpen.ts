/** Phương thức mở tệp của trình xử lý rvsc-open:// trên máy client (lệnh tương ứng nằm cứng trong client-handler/RvscOpen.ps1) */
export type OpenMethod = "open" | "folder";

export const OPEN_PROTOCOL = "rvsc-open";

/** Đường dẫn trang hướng dẫn cài trình xử lý trên máy client */
export const OPEN_GUIDE_PATH = "/open-guide";

/** Địa chỉ gọi trình xử lý: rvsc-open://<method>/?path=<đường dẫn đã mã hóa UTF-8> */
export const buildOpenUrl = (method: OpenMethod, link: string) => `${OPEN_PROTOCOL}://${method}/?path=${encodeURIComponent(link)}`;
