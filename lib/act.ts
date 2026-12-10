import "server-only";
import { z } from "zod";

/**
 * Gọi API xử lý của hệ thống nguồn khi người dùng bấm Xác nhận / Phê duyệt / Trả lại trên hộp việc,
 * hoặc Xem mẫu trước / Xuất mẫu đề nghị (action "template", chỉ đọc; hệ thống nguồn kiểm tra quyền xem đề nghị theo tài khoản).
 *
 * Danh tính: tài khoản domain của NGƯỜI ĐANG MỞ hộp việc (lấy từ SSO / IIS ở server, không nhận từ trình duyệt) được đưa vào
 * yêu cầu. Hệ thống nguồn KHÔNG tin hộp việc về quyền: nó tự tra tài khoản trong danh sách người dùng của mình và tự kiểm tra
 * người đó có đúng là người được giao ở bước hiện tại không. Không ký yêu cầu (không dùng bí mật / token): chỉ dùng trong mạng nội bộ.
 *
 * Địa chỉ cố định: POST {baseUrl}/api/inbox/act. Đặc tả đầy đủ: docs/api.md mục 7.
 */

const ACT_PATH = "/api/inbox/act";
const TIMEOUT_MS = 20_000;

export type ActAction = "approve" | "return";

export interface ActRequest {
  sourceId: string;
  stepNo: number;
  action: ActAction;
  comment: string;
  /** Tài khoản domain (không kèm domain, chữ thường) của người bấm */
  account: string;
}

const responseSchema = z.object({
  ok: z.boolean(),
  message: z.string().max(500).optional(),
  approved: z.boolean().optional(),
});

export type ActOutcome = { ok: true; message: string; approved: boolean } | { ok: false; status: number; message: string };

type SourceSystem = { key: string; baseUrl: string };

/** Hệ thống nguồn không trả lời trong TIMEOUT_MS: yêu cầu có thể vẫn đang / đã được xử lý ở đó (khác với không kết nối được) */
export const TIMED_OUT = "timeout";

/** POST tới API xử lý của hệ thống nguồn. Không theo chuyển hướng. null = không kết nối được, TIMED_OUT = quá thời gian chờ */
async function postAct(system: SourceSystem, payload: Record<string, unknown>): Promise<Response | typeof TIMED_OUT | null> {
  try {
    return await fetch(system.baseUrl + ACT_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.error(`[act] Không gọi được hệ thống ${system.key}`, e instanceof Error ? e.name : e);
    return e instanceof Error && e.name === "TimeoutError" ? TIMED_OUT : null;
  }
}

/** Gửi yêu cầu xử lý. Chỉ dùng message ngắn đã kiểm tra của hệ thống nguồn, không chuyển tiếp nội dung khác */
export async function callSourceAct(system: SourceSystem, req: ActRequest): Promise<ActOutcome> {
  const res = await postAct(system, { ...req });
  if (!res) return { ok: false, status: 0, message: "unreachable" };
  if (res === TIMED_OUT) return { ok: false, status: 0, message: TIMED_OUT };
  const parsed = responseSchema.safeParse(await res.json().catch(() => null));
  if (res.ok && parsed.success && parsed.data.ok) return { ok: true, message: parsed.data.message ?? "", approved: parsed.data.approved === true };
  return { ok: false, status: res.status, message: parsed.success ? (parsed.data.message ?? "") : "" };
}

/* ------------------------------------------------------------------ */
/* Xuất mẫu đề nghị (chỉ đọc) — cùng API xử lý, action "template"      */
/* ------------------------------------------------------------------ */

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** Tên file hệ thống nguồn đặt (header Content-Disposition) — chỉ chuyển tiếp khi đúng dạng tệp đính kèm .xlsx */
const DISPOSITION_PATTERN = /^attachment; filename="[\x20-\x7e]{1,200}\.xlsx"(; filename\*=UTF-8''[A-Za-z0-9%._~-]{1,600})?$/;

const previewSchema = z.object({
  ok: z.literal(true),
  /** HTML bảng tính do hệ thống nguồn dựng; hiển thị trong iframe sandbox (không chạy script) */
  html: z.string().max(2_000_000),
  fileName: z.string().min(1).max(200),
});

type Failure = { ok: false; status: number; message: string };
export type TemplatePreview = { ok: true; html: string; fileName: string } | Failure;
export type TemplateFile = { ok: true; body: ArrayBuffer; disposition: string } | Failure;

/** Xem / xuất mẫu chỉ đọc: quá thời gian chờ được báo như không kết nối được (thử lại không gây hại) */
async function failure(res: Response | typeof TIMED_OUT | null): Promise<Failure> {
  if (!res || res === TIMED_OUT) return { ok: false, status: 0, message: "unreachable" };
  const parsed = responseSchema.safeParse(await res.json().catch(() => null));
  return { ok: false, status: res.status, message: parsed.success ? (parsed.data.message ?? "") : "" };
}

/** HTML xem trước mẫu đề nghị (hệ thống nguồn kiểm tra quyền xem theo tài khoản) */
export async function fetchSourceTemplatePreview(system: SourceSystem, req: { sourceId: string; account: string }): Promise<TemplatePreview> {
  const res = await postAct(system, { ...req, action: "template", format: "preview" });
  if (res === TIMED_OUT || !res?.ok) return failure(res);
  const parsed = previewSchema.safeParse(await res.json().catch(() => null));
  return parsed.success ? parsed.data : { ok: false, status: 502, message: "" };
}

/** File Excel mẫu đề nghị. Chỉ nhận đúng loại .xlsx + tên file đúng dạng, không chuyển tiếp header khác */
export async function fetchSourceTemplateFile(system: SourceSystem, req: { sourceId: string; account: string }): Promise<TemplateFile> {
  const res = await postAct(system, { ...req, action: "template", format: "xlsx" });
  if (res === TIMED_OUT || !res?.ok) return failure(res);
  const disposition = res.headers.get("content-disposition") ?? "";
  if (res.headers.get("content-type") !== XLSX || !DISPOSITION_PATTERN.test(disposition)) return { ok: false, status: 502, message: "" };
  return { ok: true, body: await res.arrayBuffer(), disposition };
}
