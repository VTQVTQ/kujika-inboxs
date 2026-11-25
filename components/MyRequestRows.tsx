"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import OpenFileButton from "@/components/OpenFileButton";
import type { PortalRequestRow } from "@/db/schema";
import { isLocale } from "@/i18n/config";
import { fmtDate, fmtDateTime, fmtStampDate } from "@/lib/format";
import { requestProgress, requestState, stepStatus, type PortalFileView } from "@/lib/portal-state";

export type MyRequest = Omit<PortalRequestRow, "submittedAt" | "files"> & { submittedAt: string; fileViews: PortalFileView[] };

const COLS = ["colCode", "colSubject", "colPriority", "colSubmitted", "colProgress", "colRoute", "colActions"] as const;
const CREATE_HREF = "/tao-de-nghi";

/** Tệp đính kèm trong khung phiếu: đường dẫn đầy đủ trên máy chủ, bên dưới là nút mở trên máy của người bấm */
export function FileList({ files }: { files: PortalFileView[] }) {
  const t = useTranslations();
  return (
    <>
      {files.map((f, i) => (
        <div key={i}>
          <p className="paper-file">{f.fullPath}</p>
          {f.openable && (
            <div className="paper-file-open">
              <OpenFileButton method="open" link={f.fullPath} className="btn btn-sm">{t("openFile.open")} ↗</OpenFileButton>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

/** "Đề nghị của tôi": ô tìm theo mã / tiêu đề, bảng tiến độ; bấm dòng (hoặc nút Xem) để xem phiếu chi tiết chỉ đọc */
export default function MyRequests({ rows }: { rows: MyRequest[] }) {
  const t = useTranslations();
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "vi";
  const [q, setQ] = useState("");
  const [viewing, setViewing] = useState<MyRequest | null>(null);
  const needle = q.trim().toLowerCase();
  const list = rows.filter((r) => !needle || r.code.toLowerCase().includes(needle) || r.subject.toLowerCase().includes(needle));

  return (
    <>
      <section className="card mine-card" aria-label={t("mine.tabMine")}>
        <div className="mine-top">
          <span className="muted">{t("mine.count", { n: list.length })}</span>
          <label className="search">
            <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input type="search" className="input search-input" value={q} placeholder={t("mine.search")} aria-label={t("mine.search")} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        <div className="table-wrap">
          <table className="tbl mine-tbl">
            <thead>
              <tr>{COLS.map((c) => <th key={c} scope="col" className={c === "colActions" ? "right" : undefined}>{t(`mine.${c}`)}</th>)}</tr>
            </thead>
            <tbody>
              {list.length === 0 ? (
                <tr>
                  <td colSpan={COLS.length} className="empty">
                    {needle ? (
                      <strong>{t("mine.noMatch", { q: q.trim() })}</strong>
                    ) : (
                      <>
                        <strong>{t("mine.none")}</strong>
                        <Link href={CREATE_HREF}>{t("mine.goCreate")}</Link>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                list.map((r) => (
                  <tr key={r.id} className="row-action" title={t("common.dblHint")} onDoubleClick={() => setViewing(r)}>
                    <td className="mono nowrap">{r.code}</td>
                    <td>
                      <div className="cell-clip strong" title={r.subject}>{r.subject}</div>
                      <div className="cell-clip muted small" title={r.detail}>{r.detail.replace(/\s+/g, " ")}</div>
                    </td>
                    <td className="nowrap"><span className={`pill pill-${r.priority.toLowerCase()}`}>{t(`priority.${r.priority}`)}</span></td>
                    <td className="nowrap">{fmtDate(r.submittedAt, locale)}</td>
                    <td className="nowrap"><Progress route={r.route} /></td>
                    <td className="nowrap"><StatusCell route={r.route} /></td>
                    <td className="right nowrap"><button type="button" className="btn btn-sm" onClick={() => setViewing(r)}>{t("mine.view")}</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      {viewing && <RequestDialog row={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** Chấm tròn theo từng bước duyệt + "đã xong / tổng số" */
function Progress({ route }: { route: MyRequest["route"] }) {
  const p = requestProgress(route);
  return (
    <span className="prog" aria-label={`${p.done}/${p.total}`}>
      {p.steps.map((s, i) => <i key={i} className={`prog-${s.toLowerCase()}`} title={route[i].name} />)}
      <small>{p.done}/{p.total}</small>
    </span>
  );
}

/** Trạng thái chung: Đang xử lý (kèm đang chờ ai) / Hoàn tất / Bị trả lại */
function StatusCell({ route }: { route: MyRequest["route"] }) {
  const t = useTranslations("mine");
  const st = requestState(route);
  if (st.status === "PENDING") {
    return (
      <span className="ov">
        <span className="pill pill-medium">{t("overall.PENDING")}</span>
        <small className="muted">{t(st.waitingRole === "DECIDE" ? "waitDecide" : "waitConfirm", { name: st.waitingFor ?? "" })}</small>
      </span>
    );
  }
  return <span className={`pill ${st.status === "DONE" ? "pill-ok" : "pill-returned"}`}>{t(`overall.${st.status}`)}</span>;
}

/** Phiếu chi tiết chỉ đọc (tờ đơn giấy): nội dung đã gửi + bảng ô đóng dấu Decider / Approver */
function RequestDialog({ row, onClose }: { row: MyRequest; onClose: () => void }) {
  const t = useTranslations();
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "vi";
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const st = requestState(row.route);
  const returned = row.route.find((s, i) => stepStatus(s, i) === "RETURNED");
  // Decider ở ngoài cùng bên trái, Approver đầu tiên ở ngoài cùng bên phải (như biểu mẫu giấy)
  const stamps = row.route.map((s, i) => ({ s, status: stepStatus(s, i) })).reverse();

  return (
    <dialog ref={ref} className="modal modal-wide modal-light" aria-labelledby="my-req-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="modal-head">
        <h2 id="my-req-title">{t("inbox.view.title", { code: row.code })}</h2>
        <p className="muted">
          {t("mine.source")} · <span className={`pill pill-${row.priority.toLowerCase()}`}>{t(`priority.${row.priority}`)}</span> · {t(`mine.overall.${st.status}`)} · {t("mine.sentAt")}: {fmtDateTime(row.submittedAt, locale)}
        </p>
      </div>

      <div className="paper">
        <p className="paper-applicant">
          <span>{t("inbox.view.paper.applicant")} <span aria-hidden="true" className="paper-arrow" /></span>
          <span className="paper-name">{row.requesterName}</span>
        </p>
        <p className="paper-intro">{t("mine.paper.lead")}</p>
        <table className="paper-table paper-kv paper-subject">
          <tbody>
            <tr><th scope="row">{t("mine.paper.subject")}</th><td>{row.subject}</td></tr>
          </tbody>
        </table>
        <div className="paper-box">
          <span className="paper-box-lbl">{t("mine.detail")}</span>
          <p className="pre-wrap">{row.detail}</p>
        </div>
        {row.fileViews.length > 0 && (
          <div className="paper-box">
            <span className="paper-box-lbl">{t("mine.files")}</span>
            <FileList files={row.fileViews} />
          </div>
        )}
        {returned?.comment && <p className="paper-ret"><b>{t("mine.paper.returnedReason")}</b> {returned.comment}</p>}

        <div className="paper-right">
          <table className="paper-stamps">
            <thead>
              <tr>{stamps.map(({ s }, i) => <th key={i} scope="col">{s.role === "DECIDE" ? t("shinsei.route.decider") : t("shinsei.route.approver")}</th>)}</tr>
            </thead>
            <tbody>
              <tr>
                {stamps.map(({ s, status }, i) => (
                  <td key={i}>
                    {status === "DONE" || status === "RETURNED" ? (
                      <div className="stamp" data-status={status}>
                        <span className="seal">{t(`inbox.view.seal.${status}`)}</span>
                        <div className="stamp-name">{s.name}</div>
                        <div className="stamp-date">{fmtStampDate(s.actedAt ?? null)}</div>
                      </div>
                    ) : (
                      <span className="stamp-name">{s.name}</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="modal-foot">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>{t("common.close")}</button>
      </div>
    </dialog>
  );
}
