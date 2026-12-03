import type { PortalRouteStep, PortalStepStatus } from "@/db/schema";

/** Khóa hệ thống nguồn của các đề nghị tạo từ trang Tạo đề nghị (để ở đây để component client dùng được) */
export const PORTAL_SYSTEM = "portal";

/** Việc có hệ thống gốc để mở không: đề nghị tạo ngay trên hộp việc thì không có (không hiện nút Mở ở hệ thống gốc) */
export const hasOrigin = (system: string) => system !== PORTAL_SYSTEM;

/** Trạng thái từng bước (bản ghi cũ chưa có thì: bước đầu chờ, các bước sau chưa tới lượt) */
export const stepStatus = (s: PortalRouteStep, i: number): PortalStepStatus => s.status ?? (i === 0 ? "PENDING" : "WAITING");

/** Trạng thái chung của đề nghị: có bước bị trả lại / tất cả đã duyệt / còn đang chờ ai */
export function requestState(route: PortalRouteStep[]): { status: "RETURNED" | "DONE" | "PENDING"; waitingFor: string | null; waitingRole: PortalRouteStep["role"] | null } {
  const sts = route.map(stepStatus);
  if (sts.includes("RETURNED")) return { status: "RETURNED", waitingFor: null, waitingRole: null };
  if (sts.every((s) => s === "DONE")) return { status: "DONE", waitingFor: null, waitingRole: null };
  const i = sts.indexOf("PENDING");
  return { status: "PENDING", waitingFor: route[i]?.name ?? null, waitingRole: route[i]?.role ?? null };
}

/** Tiến độ duyệt: trạng thái từng bước + số bước đã xong */
export function requestProgress(route: PortalRouteStep[]): { steps: PortalStepStatus[]; done: number; total: number } {
  const steps = route.map(stepStatus);
  return { steps, done: steps.filter((x) => x === "DONE").length, total: steps.length };
}

/** Tệp đính kèm để hiển thị: tên + đường dẫn đầy đủ trên máy chủ */
export type PortalFileView = { name: string; fullPath: string; /** false = bản ghi cũ chỉ có tên, không có đường dẫn thật để mở */ openable: boolean; };
