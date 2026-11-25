import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Quy tắc mở tệp gửi cho trình xử lý trên máy client. Chỉ có thể THU HẸP quy tắc nền viết cứng trong RvscOpen.ps1
 * (allowedRoots rỗng = mọi đường dẫn UNC được phép).
 */
export type OpenRules = {
  version: 1;
  enabledMethods: string[];
  allowedRoots: string[];
  deniedRoots: string[];
  blockedExtensions: string[];
};

const DEFAULT_RULES: OpenRules = { version: 1, enabledMethods: ["open", "folder"], allowedRoots: [], deniedRoots: [], blockedExtensions: [] };

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Đọc config/open-rules.json mỗi lần gọi (sửa file là có hiệu lực ngay). Thiếu / hỏng / sai schema thì dùng mặc định. */
export async function getOpenRules(): Promise<OpenRules> {
  try {
    const raw = JSON.parse(await readFile(path.join(process.cwd(), "config", "open-rules.json"), "utf8")) as Partial<OpenRules>;
    if (raw.version !== 1 || !isStrings(raw.enabledMethods) || !isStrings(raw.allowedRoots) || !isStrings(raw.deniedRoots) || !isStrings(raw.blockedExtensions)) return DEFAULT_RULES;
    return { version: 1, enabledMethods: raw.enabledMethods, allowedRoots: raw.allowedRoots, deniedRoots: raw.deniedRoots, blockedExtensions: raw.blockedExtensions };
  } catch {
    return DEFAULT_RULES;
  }
}
