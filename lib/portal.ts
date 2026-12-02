import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { inboxSystems, portalRequests, type PortalFile, type PortalRequestRow, type PortalRouteStep, type PortalStepStatus, type RequestPriority } from "@/db/schema";
import type { Person } from "@/app/(app)/shinsei/types";
import { type AccountInfo, ADMIN_GROUP, getAccountsByUsernames, listActiveAccounts } from "@/lib/account-db";
import type { InboxItem } from "@/lib/contract";
import { BASE_PATH } from "@/lib/base-path";
import { db } from "@/lib/db";
import { requestState, stepStatus } from "@/lib/portal-state";
import { replaceForSource } from "@/lib/store";

/** Khóa hệ thống nguồn của các đề nghị tạo từ trang Tạo đề nghị */
export const PORTAL_SYSTEM = "portal";
const PORTAL_PATH = "/tao-de-nghi";

export type NewPortalRequest = {
  requesterAccount: string;
  requesterName: string;
  subject: string;
  detail: string;
  priority: RequestPriority;
  files: PortalFile[];
  route: { account: string; name: string; role: PortalRouteStep["role"] }[];
};

/** Mã đề nghị: ĐN-KH-<năm tháng>-<số thứ tự 3 chữ số theo mã tự tăng> */
const makeCode = (id: number, at: Date) => `ĐN-KH-${at.getFullYear()}${String(at.getMonth() + 1).padStart(2, "0")}-${String(id).padStart(3, "0")}`;

/**
 * Hệ thống "Cổng đề nghị" phải có trong inbox_systems (tự đăng ký lần đầu; cho xử lý ngay trên hộp việc, không dùng mã API).
 * Đề nghị nằm ngay trong ứng dụng này nên địa chỉ gốc chỉ là BASE_PATH: link mở việc = "/approval/tao-de-nghi", trình duyệt tự ghép
 * với tên miền đang mở → đúng ở dev lẫn sau IIS mà không cần cấu hình. Dòng đã có (từng lưu "http://localhost:3001", thiếu tiền tố) được sửa lại.
 */
async function ensurePortalSystem() {
  await db
    .insert(inboxSystems)
    .values({ key: PORTAL_SYSTEM, nameVi: "Cổng đề nghị", nameJa: "申請ポータル", baseUrl: BASE_PATH, tokenHash: createHash("sha256").update(randomBytes(32)).digest("hex"), inlineAct: true })
    .onConflictDoUpdate({ target: inboxSystems.key, set: { baseUrl: BASE_PATH }, setWhere: sql`${inboxSystems.baseUrl} <> ${BASE_PATH}` });
}

/** Làm hộp việc khớp với đề nghị: mỗi bước đã tới lượt hoặc đã xong là một việc của người duyệt; bước chưa tới lượt chỉ có trong tuyến */
async function syncInbox(r: PortalRequestRow) {
  const submittedAt = r.submittedAt;
  const items: InboxItem[] = r.route.flatMap((s, i) => {
    const status = stepStatus(s, i);
    if (status === "WAITING") return [];
    return [{
      stepNo: i + 1, sourceType: "KHAC", role: s.role, assigneeAccount: s.account, status, code: r.code, title: r.subject,
      requesterName: r.requesterName, priority: r.priority, deepLink: PORTAL_PATH, summary: {}, submittedAt, actedAt: s.actedAt ? new Date(s.actedAt) : null,
    }];
  });
  await replaceForSource(
    PORTAL_SYSTEM,
    String(r.id),
    items,
    new Date(),
    {
      route: r.route.map((s, i) => ({ stepNo: i + 1, role: s.role, assigneeAccount: s.account, assigneeName: s.name, status: stepStatus(s, i), actedAt: s.actedAt ?? null })),
      // Biểu mẫu chi tiết hiển thị theo dòng: một dòng gồm tiêu đề và nội dung đề nghị
      lines: [{ name: r.subject, qty: 1, reason: r.detail.slice(0, 500) }],
    },
  );
}

let backfill: Promise<void> | null = null;

/**
 * Đồng bộ hộp việc cho mọi đề nghị đã lưu (đề nghị tạo trước khi có cơ chế đẩy việc sẽ chưa có dòng nào trong hộp).
 * Chạy một lần mỗi tiến trình; idempotent. Lỗi thì lần sau thử lại và không chặn trang.
 */
export function ensurePortalInboxSynced(): Promise<void> {
  backfill ??= (async () => {
    try {
      const all = await db.select().from(portalRequests);
      if (all.length === 0) return;
      await ensurePortalSystem();
      for (const r of all) await syncInbox(r);
    } catch (e) {
      backfill = null;
      console.error("ensurePortalInboxSynced", e);
    }
  })();
  return backfill;
}

/** Lưu một đề nghị mới và đưa việc của người duyệt đầu tiên vào hộp việc; trả về dòng đã lưu (có số đề nghị) */
export async function createPortalRequest(input: NewPortalRequest): Promise<PortalRequestRow> {
  await ensurePortalSystem();
  const row = await db.transaction(async (tx) => {
    const now = new Date();
    const route: PortalRouteStep[] = input.route.map((s, i) => ({ ...s, status: i === 0 ? "PENDING" : "WAITING", actedAt: null, comment: "" }));
    // Số đề nghị phụ thuộc mã tự tăng nên chèn trước bằng mã tạm rồi cập nhật ngay trong cùng giao dịch
    const [ins] = await tx.insert(portalRequests).values({ ...input, route, code: `tmp-${crypto.randomUUID()}`, submittedAt: now }).returning();
    const [done] = await tx.update(portalRequests).set({ code: makeCode(ins.id, now) }).where(eq(portalRequests.id, ins.id)).returning();
    return done;
  });
  try {
    await syncInbox(row);
  } catch (e) {
    // Không để lại đề nghị mà người duyệt không nhận được
    await db.delete(portalRequests).where(eq(portalRequests.id, row.id));
    throw e;
  }
  return row;
}

/**
 * Người có thể đặt vào luồng duyệt: tài khoản đang hoạt động thuộc nhóm group-admin trong rvsc_acc_db, trừ chính người gửi
 * (giống getApprovalSetup của hệ thống kho). Đọc mới mỗi lần, không lưu lại.
 */
export async function listPortalApprovers(requesterAccount: string): Promise<Person[]> {
  const me = requesterAccount.toLowerCase();
  return (await listActiveAccounts(ADMIN_GROUP)).filter((a) => a.account !== me).map((a) => ({ id: a.account, name: a.name }));
}

/**
 * Kiểm tra luồng duyệt gửi lên (không tin trình duyệt, giống assertValidRoute của kho): không trùng người, không có chính người gửi,
 * mọi người đều đang hoạt động thuộc nhóm group-admin. Hợp lệ → luồng kèm họ tên + họ tên người gửi; không hợp lệ → null.
 */
export async function resolvePortalRoute(requesterAccount: string, ids: string[]): Promise<{ route: NewPortalRequest["route"]; requesterName: string | null } | null> {
  const me = requesterAccount.toLowerCase();
  const route = ids.map((id) => id.toLowerCase());
  if (!route.length || new Set(route).size !== route.length || route.includes(me)) return null;
  const found = await getAccountsByUsernames([...route, me]);
  const people = route.map((id) => found.get(id));
  if (people.some((p) => !p || !p.isActive || p.group !== ADMIN_GROUP)) return null;
  return {
    route: (people as AccountInfo[]).map((p, i) => ({ account: p.account, name: p.name, role: i === route.length - 1 ? "DECIDE" : "CONFIRM" })),
    requesterName: found.get(me)?.name ?? null,
  };
}

/** Các đề nghị do chính người này gửi, mới nhất trước */
export async function listMyRequests(account: string): Promise<PortalRequestRow[]> {
  return db.select().from(portalRequests).where(eq(portalRequests.requesterAccount, account)).orderBy(desc(portalRequests.submittedAt), desc(portalRequests.id));
}

export type PortalActOutcome = { ok: true; approved: boolean } | { ok: false; reason: "not_actionable" };

/**
 * Xác nhận / phê duyệt / trả lại một việc của đề nghị tạo từ trang Tạo đề nghị (xử lý ngay trong ứng dụng này).
 * Chỉ người được giao ở bước đang chờ mới xử lý được. Duyệt: bước xong, bước kế tiếp tới lượt. Trả lại: dừng luồng.
 */
export async function actOnPortalRequest(account: string, sourceId: string, stepNo: number, action: "approve" | "return", comment: string): Promise<PortalActOutcome> {
  const id = Number(sourceId);
  if (!Number.isInteger(id)) return { ok: false, reason: "not_actionable" };
  const updated = await db.transaction(async (tx) => {
    // Khóa dòng để hai người bấm cùng lúc không ghi chồng
    const [cur] = await tx.select().from(portalRequests).where(eq(portalRequests.id, id)).for("update");
    if (!cur) return null;
    const i = stepNo - 1;
    const step = cur.route[i];
    if (!step || step.account !== account || stepStatus(step, i) !== "PENDING") return null;
    const now = new Date().toISOString();
    const route = cur.route.map((s, j) => {
      if (j === i) return { ...s, status: (action === "approve" ? "DONE" : "RETURNED") as PortalStepStatus, actedAt: now, comment };
      if (j === i + 1 && action === "approve") return { ...s, status: "PENDING" as PortalStepStatus };
      return s;
    });
    const [row] = await tx.update(portalRequests).set({ route }).where(and(eq(portalRequests.id, id), sql`true`)).returning();
    return row;
  });
  if (!updated) return { ok: false, reason: "not_actionable" };
  await syncInbox(updated);
  return { ok: true, approved: action === "approve" && requestState(updated.route).status === "DONE" };
}
