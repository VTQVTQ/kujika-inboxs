import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Đọc cấu hình ngôn ngữ từ ./i18n/request.ts
const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Gửi đề nghị kèm tệp: 1 tệp tối đa 10 MB (kiểm tra chính xác ở server)
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
};

export default withNextIntl(nextConfig);
