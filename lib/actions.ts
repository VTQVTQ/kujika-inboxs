"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { callSourceAct, fetchSourceTemplatePreview, TIMED_OUT } from "@/lib/act";
import { recordAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { getAuthProvider, USER_COOKIE } from "@/lib/auth-identity";
import { eq } from "drizzle-orm";
import { approvalInbox, portalRequests } from "@/db/schema";
import { db } from "@/lib/db";
import { fileViews, removeUploads, saveUploads } from "@/lib/portal-files";
import { fileRejection, MAX_FILE_BYTES, MAX_FILES } from "@/lib/portal-upload-rules";
import type { PortalFileView } from "@/lib/portal-state";
import { actOnPortalRequest, createPortalRequest, PORTAL_SYSTEM, resolvePortalRoute } from "@/lib/portal";
import { findActionableItem, findExportableItem, getInboxDetail, type InboxDetail, markItemActed } from "@/lib/store";

/** Tài khoản AD: chữ, số, ".", "_", "-" */
const ACCOUNT_PATTERN = /^[a-z0-9._-]{1,100}$/;

/** Chỉ môi trường dev: chọn tài khoản thử (ở SSO / IIS / đăng nhập thử danh tính do hệ thống xác định, không đổi được) */
export async function switchUserAction(account: string) {
  if (getAuthProvider() !== "dev") return;
  const value = account.trim().toLowerCase();
  if (!ACCOUNT_PATTERN.test(value)) return;
  (await cookies()).set(USER_COOKIE, value, { path: "/", sameSite: "lax" });
  revalidatePath("/", "layout");
}

/** Giới hạn độ dài ý kiến / lý do (khớp giới hạn ở hệ thống nguồn) */
const COMMENT_MAX = 500;

const actSchema = z.object({ id: z.number().int().positive(), action: z.enum(["approve", "return"]), comment: z.string().max(COMMENT_MAX) });

/**
 * Kết quả xử lý một việc. Lỗi: commentError = lỗi nằm ở ô ý kiến (thiếu lý do trả lại);
 * retryable = lỗi đường truyền / hết thời gian chờ, bấm lại có thể được (lỗi do hệ thống nguồn từ chối thì bấm lại vẫn lỗi).
 */
export type ActActionResult = { ok: true; message: string; approved: boolean } | { ok: false; error: string; commentError?: boolean; retryable?: boolean };

/**
 * Xác nhận / phê duyệt / trả lại một việc ngay trên hộp việc: gọi API của hệ thống nguồn kèm tài khoản domain của người đang đăng nhập
 * (lấy ở server, không nhận từ trình duyệt). Quyền do hệ thống nguồn kiểm tra; ở đây chỉ nhận việc ĐÚNG là của người này.
 */
export async function actOnItemAction(id: number, action: "approve" | "return", comment: string): Promise<ActActionResult> {
  const t = await getTranslations("inbox.act");
  const input = actSchema.safeParse({ id, action, comment: comment.trim() });
  if (!input.success) return { ok: false, error: t("invalid") };
  if (input.data.action === "return" && !input.data.comment) return { ok: false, error: t("reasonRequired"), commentError: true };

  const user = await getCurrentUser();
  const found = await findActionableItem(user.account, input.data.id);
  const audit = { action: `item.${input.data.action}`, actor: `user:${user.account}`, method: "ACTION", path: "/viec-can-xu-ly" };
  if (!found) {
    await recordAudit({ ...audit, result: "DENIED", status: 409, errorCode: "not_actionable" });
    revalidatePath("/viec-can-xu-ly");
    return { ok: false, error: t("notActionable") };
  }

  const { item, system } = found;
  // Đề nghị tạo ngay trong ứng dụng này: xử lý nội bộ, không gọi API hệ thống ngoài
  const outcome: Awaited<ReturnType<typeof callSourceAct>> =
    system.key === PORTAL_SYSTEM
      ? await actOnPortalRequest(user.account, item.sourceId, item.stepNo, input.data.action, input.data.comment).then((r) =>
          r.ok ? { ok: true as const, message: "", approved: r.approved } : { ok: false as const, status: 409, message: "" },
        )
      : await callSourceAct(system, { sourceId: item.sourceId, stepNo: item.stepNo, action: input.data.action, comment: input.data.comment, account: user.account });
  await recordAudit({
    ...audit,
    result: outcome.ok ? "OK" : outcome.status === 401 || outcome.status === 403 ? "DENIED" : "ERROR",
    status: outcome.ok ? 200 : outcome.status,
    system: system.key,
    sourceId: item.sourceId,
    stepNo: String(item.stepNo),
    ...(outcome.ok ? {} : { errorCode: outcome.status === 0 ? (outcome.message === TIMED_OUT ? "timeout" : "unreachable") : "rejected" }),
  });
  // Hệ thống nguồn chỉ đẩy trạng thái mới sang SAU khi trả lời → tự đánh dấu việc này trước, rồi làm mới danh sách
  if (outcome.ok) await markItemActed(item.id, input.data.action === "approve" ? "DONE" : "RETURNED");
  revalidatePath("/viec-can-xu-ly");
  revalidatePath("/tao-de-nghi");
  if (outcome.ok) return { ok: true, message: outcome.message || t("done"), approved: outcome.approved };
  // Hết thời gian chờ: hệ thống nguồn có thể đã xử lý xong → không báo "không kết nối được", nhắc kiểm tra lại danh sách
  if (outcome.status === 0) return { ok: false, error: t(outcome.message === TIMED_OUT ? "timeout" : "unreachable"), retryable: true };
  return { ok: false, error: outcome.message || t("failed") };
}

/** Nội dung hộp thoại xem. portal = tiêu đề + nội dung đề nghị tạo trên hộp việc (null với việc của hệ thống nguồn) */
export type InboxViewDetail = InboxDetail & { files: PortalFileView[]; portal: { subject: string; detail: string } | null };

/** Tuyến phê duyệt + các dòng hàng của đề nghị chứa việc này (để hiện trong hộp thoại xem) */
export async function getDetailAction(id: number): Promise<InboxViewDetail> {
  if (!Number.isInteger(id) || id <= 0) return { route: [], lines: [], files: [], portal: null };
  const user = await getCurrentUser();
  const detail = await getInboxDetail(user.account, id);
  if (detail.route.length === 0) return { ...detail, files: [], portal: null };
  // Đề nghị tạo từ trang Tạo đề nghị: kèm tiêu đề, nội dung đầy đủ và tệp đính kèm (getInboxDetail đã xác nhận việc này là của người đang xem)
  const [own] = await db.select({ system: approvalInbox.sourceSystem, sourceId: approvalInbox.sourceId }).from(approvalInbox).where(eq(approvalInbox.id, id)).limit(1);
  if (!own || own.system !== PORTAL_SYSTEM) return { ...detail, files: [], portal: null };
  const [req] = await db
    .select({ files: portalRequests.files, subject: portalRequests.subject, detail: portalRequests.detail })
    .from(portalRequests)
    .where(eq(portalRequests.id, Number(own.sourceId)))
    .limit(1);
  return { ...detail, files: req ? fileViews(req) : [], portal: req ? { subject: req.subject, detail: req.detail } : null };
}

const submitSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  detail: z.string().trim().min(1).max(4000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  route: z.array(z.string()).min(1).max(10),
});

export type SubmitShinseiResult = { ok: true; code: string; firstName: string } | { ok: false; error: string };

/** Gửi đề nghị từ trang Tạo đề nghị: lưu lại để người gửi xem lại ở "Đề nghị của tôi" (người gửi lấy ở server) */
export async function submitShinseiAction(form: FormData): Promise<SubmitShinseiResult> {
  const t = await getTranslations("shinsei");
  let input: unknown;
  try { input = JSON.parse(String(form.get("data") ?? "")); } catch { return { ok: false, error: t("submitInvalid") }; }
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: t("submitInvalid") };
  const uploads = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (uploads.length > MAX_FILES) return { ok: false, error: t("filesTooMany", { n: MAX_FILES }) };
  const big = uploads.find((f) => f.size > MAX_FILE_BYTES);
  if (big) return { ok: false, error: t("fileTooBig", { name: big.name, mb: MAX_FILE_BYTES / 1024 / 1024 }) };
  // Đuôi bị chặn / không có đuôi: từ chối trước khi ghi bất kỳ tệp nào
  const bad = uploads.find((f) => fileRejection(f.name));
  if (bad) return { ok: false, error: t(fileRejection(bad.name) === "noExt" ? "fileNoExt" : "fileBlocked", { name: bad.name }) };
  const v = parsed.data;
  const user = await getCurrentUser();
  // Tuyến kiểm tra lại với danh bạ tài khoản: đang hoạt động, nhóm group-admin, không trùng, không phải chính người gửi
  const resolved = await resolvePortalRoute(user.account, v.route);
  if (!resolved) return { ok: false, error: t("submitInvalid") };
  const { route } = resolved;

  let saved: Awaited<ReturnType<typeof saveUploads>> = [];
  try {
    saved = await saveUploads(uploads);
    const row = await createPortalRequest({ requesterAccount: user.account, requesterName: resolved.requesterName ?? user.display, subject: v.subject, detail: v.detail, priority: v.priority, files: saved, route });
    revalidatePath("/tao-de-nghi");
    revalidatePath("/viec-can-xu-ly");
    return { ok: true, code: row.code, firstName: route[0].name };
  } catch (e) {
    console.error("submitShinseiAction", e);
    await removeUploads(saved);
    return { ok: false, error: t("submitFailed") };
  }
}

export type TemplatePreviewResult = { ok: true; html: string; fileName: string } | { ok: false; error: string };

/**
 * Xem mẫu trước đề nghị (cùng mẫu với nút Xuất mẫu ở hệ thống gốc): hộp việc chỉ chuyển lời gọi đã ký kèm tài khoản người đang đăng nhập,
 * hệ thống nguồn tự kiểm tra quyền xem đề nghị. Chỉ đọc nên không ghi nhật ký (tải file mới ghi: route xuat-mau).
 */
export async function getTemplatePreviewAction(id: number): Promise<TemplatePreviewResult> {
  const t = await getTranslations("inbox.template");
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: t("notFound") };
  const user = await getCurrentUser();
  const found = await findExportableItem(user.account, id);
  if (!found) return { ok: false, error: t("notFound") };
  const r = await fetchSourceTemplatePreview(found.system, { sourceId: found.item.sourceId, account: user.account });
  if (r.ok) return r;
  if (r.status === 0) return { ok: false, error: t("unreachable") };
  return { ok: false, error: r.message || t("failed") };
}
