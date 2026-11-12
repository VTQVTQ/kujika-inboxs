import type { PortalRouteStep, PortalStepStatus } from "@/db/schema";

/** Trạng thái từng bước (bản ghi cũ chưa có thì: bước đầu chờ, các bước sau chưa tới lượt) */
export const stepStatus = (s: PortalRouteStep, i: number): PortalStepStatus => s.status ?? (i === 0 ? "PENDING" : "WAITING");

/** Trạng thái chung của đề nghị: có bước bị trả lại / tất cả đã duyệt / còn đang chờ ai */
export function requestState(route: PortalRouteStep[]): { status: "RETURNED" | "DONE" | "PENDING"; waitingFor: string | null } {
  const sts = route.map(stepStatus);
  if (sts.includes("RETURNED")) return { status: "RETURNED", waitingFor: null };
  if (sts.every((s) => s === "DONE")) return { status: "DONE", waitingFor: null };
  const i = sts.indexOf("PENDING");
  return { status: "PENDING", waitingFor: route[i]?.name ?? null };
}
