import { getOpenRules } from "@/lib/openRules";

export const dynamic = "force-dynamic";

/**
 * Quy tắc mở tệp cho trình xử lý rvsc-open:// trên máy client. Công khai trong mạng nội bộ (không cần đăng nhập)
 * vì trình xử lý là tiến trình PowerShell không có danh tính trình duyệt; chỉ chứa quy tắc thu hẹp, không có bí mật.
 */
export async function GET() {
  return Response.json(await getOpenRules(), { headers: { "Cache-Control": "no-store" } });
}
