import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { BASE_PATH } from "./lib/base-path";

// Đọc cấu hình ngôn ngữ từ ./i18n/request.ts
const withNextIntl = createNextIntlPlugin();

// Thời điểm build dạng yyyy.mm.dd.hh.mm (múi giờ Asia/Ho_Chi_Minh), nhúng vào bundle lúc build
const buildTime = (() => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}.${p.month}.${p.day}.${p.hour}.${p.minute}`;
})();

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_TIME: buildTime },
  // Tiền tố đường dẫn khi chạy sau IIS/reverse proxy chung domain với app khác (xem lib/base-path.ts)
  basePath: BASE_PATH,
  // Gói chạy production gọn (.next/standalone: chỉ phần node_modules thật sự dùng) — deploy/build-release.ps1 đóng gói từ đây
  output: "standalone",
  reactStrictMode: true,
  // Ẩn header "X-Powered-By: Next.js" (production chạy thẳng server.js do Next tự sinh, không qua Express)
  poweredByHeader: false,
  // Gửi đề nghị kèm tệp: 1 tệp tối đa 10 MB (kiểm tra chính xác ở server)
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
};

export default withNextIntl(nextConfig);
