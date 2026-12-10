import "server-only";
import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { approvalInbox, inboxSystems, type InboxSystemRow } from "@/db/schema";
import { db } from "@/lib/db";
import { ApiError } from "@/lib/api-error";
import { type z } from "zod";
import { type createSystemSchema, normalizeBaseUrl, type patchSystemSchema } from "@/lib/contract";

/**
 * Cột token_hash không còn dùng (API không dùng mã API nữa) nhưng vẫn NOT NULL trong DB:
 * ghi một giá trị ngẫu nhiên để khỏi phải đổi cấu trúc DB.
 */
const unusedTokenHash = () => randomBytes(32).toString("hex");

/** Hệ thống trả ra ngoài: bỏ cột token_hash (không còn dùng) */
export type PublicSystem = Omit<InboxSystemRow, "tokenHash">;

function toPublic({ tokenHash: _tokenHash, ...rest }: InboxSystemRow): PublicSystem {
  return rest;
}

function baseUrlOrThrow(raw: string) {
  const url = normalizeBaseUrl(raw);
  if (!url) throw new ApiError(400, "invalid_base_url", "baseUrl phải là địa chỉ http(s)://host[:port][/tiền tố], không kèm user/password, query, #");
  return url;
}

export async function listSystems() {
  return (await db.select().from(inboxSystems).orderBy(asc(inboxSystems.key))).map(toPublic);
}

export async function getSystem(key: string) {
  const [row] = await db.select().from(inboxSystems).where(eq(inboxSystems.key, key)).limit(1);
  return row ?? null;
}

export async function getSystemOrThrow(key: string) {
  const row = await getSystem(key);
  if (!row) throw new ApiError(404, "system_not_found", "Hệ thống chưa được đăng ký");
  return row;
}

/** Đăng ký hệ thống mới */
export async function createSystem(input: z.output<typeof createSystemSchema>) {
  const [row] = await db
    .insert(inboxSystems)
    .values({ ...input, baseUrl: baseUrlOrThrow(input.baseUrl), tokenHash: unusedTokenHash() })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new ApiError(409, "system_exists", "Khóa hệ thống đã tồn tại");
  return { system: toPublic(row) };
}

export async function updateSystem(key: string, input: z.output<typeof patchSystemSchema>) {
  const { baseUrl, ...rest } = input;
  const [row] = await db
    .update(inboxSystems)
    .set({ ...rest, ...(baseUrl !== undefined ? { baseUrl: baseUrlOrThrow(baseUrl) } : {}), updatedAt: new Date() })
    .where(eq(inboxSystems.key, key))
    .returning();
  if (!row) throw new ApiError(404, "system_not_found", "Hệ thống chưa được đăng ký");
  return toPublic(row);
}

/** Xóa hệ thống: chỉ khi không còn việc nào (muốn ngừng dùng thì đặt isActive = false) */
export async function deleteSystem(key: string) {
  const [item] = await db.select({ id: approvalInbox.id }).from(approvalInbox).where(eq(approvalInbox.sourceSystem, key)).limit(1);
  if (item) throw new ApiError(409, "system_has_items", "Hệ thống còn việc trong hộp việc: xóa các việc trước hoặc đặt isActive = false");
  const deleted = await db.delete(inboxSystems).where(eq(inboxSystems.key, key)).returning({ key: inboxSystems.key });
  if (!deleted.length) throw new ApiError(404, "system_not_found", "Hệ thống chưa được đăng ký");
}

/** Máy chủ nội bộ: base_url trỏ thẳng Node (để gọi xử lý từ máy chủ), trình duyệt không mở được */
const LOOPBACK_HOST = "127.0.0.1";

/**
 * Link mở việc ở hệ thống gốc = địa chỉ gốc + deep_link.
 * base_url là 127.0.0.1 → chỉ giữ đường dẫn (VD /storage/de-nghi/12): trình duyệt tự ghép với
 * tên miền IIS đang mở. Địa chỉ khác giữ nguyên.
 */
export function itemUrl(baseUrl: string, deepLink: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return baseUrl + deepLink; // không phải URL tuyệt đối (VD /storage) → giữ nguyên
  }
  if (url.hostname !== LOOPBACK_HOST) return baseUrl + deepLink;
  return url.pathname.replace(/\/+$/, "") + deepLink;
}
