import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PortalFile, PortalRequestRow } from "@/db/schema";
import type { PortalFileView } from "@/lib/portal-state";

/** Thư mục lưu tệp đính kèm trên máy chủ (đặt bằng UPLOAD_DIR; mặc định ./uploads, đã loại khỏi git) */
const root = () => path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));

/** Tên tệp an toàn để đặt trên đĩa: bỏ thư mục, ký tự điều khiển và ký tự không hợp lệ ở Windows */
const safeName = (name: string) => {
  const base = path.basename(name.replace(/\\/g, "/")).replace(/[\u0000-\u001f<>:"|?*]/g, "_").trim().slice(0, 150);
  return base && base !== "." && base !== ".." ? base : "file";
};

/** Lưu các tệp tải lên; trả về tên gốc + đường dẫn tương đối. Lỗi giữa chừng thì xóa các tệp đã ghi. */
export async function saveUploads(files: File[]): Promise<PortalFile[]> {
  const now = new Date();
  const dir = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}`;
  const saved: PortalFile[] = [];
  try {
    await mkdir(path.join(root(), dir), { recursive: true });
    for (const f of files) {
      const name = safeName(f.name);
      // Hai tệp trùng tên trong cùng một lần gửi: đặt thêm số thứ tự để không ghi đè
      const finalName = saved.some((s) => s.name === name) ? `${saved.length}-${name}` : name;
      const rel = `${dir}/${finalName}`;
      await writeFile(path.join(root(), rel), Buffer.from(await f.arrayBuffer()), { flag: "wx" });
      saved.push({ name: finalName, path: rel, size: f.size });
    }
  } catch (e) {
    await removeUploads(saved);
    throw e;
  }
  return saved;
}

export async function removeUploads(files: PortalFile[]) {
  await Promise.all(files.map((f) => rm(path.join(root(), f.path), { force: true }).catch(() => undefined)));
}

/**
 * Đường dẫn đầy đủ hiển thị và dùng để mở tệp trên máy client. Đặt FILE_OPEN_BASE (ví dụ \\172.20.123.22\common\申請書)
 * khi thư mục lưu tệp được chia sẻ trên mạng nội bộ; chưa đặt thì dùng chính thư mục lưu tệp (UPLOAD_DIR).
 */
const openBase = () => (process.env.FILE_OPEN_BASE ? path.win32.normalize(process.env.FILE_OPEN_BASE) : root());
const fullPathOf = (rel: string) => (process.env.FILE_OPEN_BASE ? path.win32.join(openBase(), ...rel.split("/")) : path.resolve(root(), rel));

/** Tệp đính kèm của một đề nghị ở dạng để hiển thị: tên + đường dẫn đầy đủ (bản ghi cũ chỉ có tên) */
export function fileViews(row: Pick<PortalRequestRow, "files">): PortalFileView[] {
  return row.files.map((f) => (typeof f === "string" ? { name: f, fullPath: f, openable: false } : { name: f.name, fullPath: fullPathOf(f.path), openable: true }));
}
