"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PortalRequestRow } from "@/db/schema";
import { isLocale } from "@/i18n/config";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { requestState, stepStatus } from "@/lib/portal-state";

export type MyRequest = Omit<PortalRequestRow, "submittedAt"> & { submittedAt: string };

/** Thân bảng "Đề nghị của tôi": bấm dòng (hoặc nút Xem) để xem lại nội dung đã gửi */
export default function MyRequestRows({ rows }: { rows: MyRequest[] }) {
  const t = useTranslations();
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "vi";
  const [viewing, setViewing] = useState<MyRequest | null>(null);

  return (
    <>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="row-action" title={t("common.dblHint")} onDoubleClick={() => setViewing(r)}>
            <td className="mono nowrap">{r.code}</td>
            <td><div className="cell-clip strong" title={r.subject}>{r.subject}</div></td>
            <td className="nowrap"><span className={`pill pill-${r.priority.toLowerCase()}`}>{t(`priority.${r.priority}`)}</span></td>
            <td className="nowrap"><StateText route={r.route} /></td>
            <td className="nowrap">{fmtDate(r.submittedAt, locale)}</td>
            <td className="right nowrap"><button type="button" className="btn btn-sm" onClick={() => setViewing(r)}>{t("mine.view")}</button></td>
          </tr>
        ))}
      </tbody>
      {/* <dialog> không được nằm trong <table>: đưa ra document.body */}
      {viewing && createPortal(<RequestDialog row={viewing} onClose={() => setViewing(null)} />, document.body)}
    </>
  );
}

/** Trạng thái chung của đề nghị: đang chờ ai / đã duyệt hết / bị trả lại */
function StateText({ route }: { route: MyRequest["route"] }) {
  const t = useTranslations("mine");
  const st = requestState(route);
  if (st.status === "PENDING") return <span>{t("state.PENDING", { name: st.waitingFor ?? "" })}</span>;
  return <span className={st.status === "DONE" ? "state-ok" : "form-error"}>{t(`state.${st.status}`)}</span>;
}

function RequestDialog({ row, onClose }: { row: MyRequest; onClose: () => void }) {
  const t = useTranslations();
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "vi";
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog ref={ref} className="modal modal-wide" aria-labelledby="my-req-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="modal-head">
        <h2 id="my-req-title">{t("mine.dialogTitle", { code: row.code })}</h2>
        <p className="muted">
          <span className={`pill pill-${row.priority.toLowerCase()}`}>{t(`priority.${row.priority}`)}</span> · {t("mine.sentAt")}: {fmtDateTime(row.submittedAt, locale)}
        </p>
      </div>
      <div className="modal-body">
        <h3 className="field-label">{row.subject}</h3>
        <div>
          <div className="muted small">{t("mine.detail")}</div>
          <p className="pre-wrap">{row.detail}</p>
        </div>
        <div>
          <div className="muted small">{t("mine.files")}</div>
          {row.files.length ? <ul>{row.files.map((f, i) => <li key={i}>{f}</li>)}</ul> : <p className="muted">{t("mine.noFiles")}</p>}
        </div>
        <div>
          <div className="muted small">{t("mine.route")}</div>
          <ol className="rt-list">
            <li className="rt-step is-done"><span className="rt-role">{t("shinsei.route.initiator")}</span><b>{t("mine.you")}</b></li>
            {row.route.map((s, i) => (
              <li key={i} className={`rt-step${s.role === "DECIDE" ? " is-dec" : ""}`}>
                <span className="rt-role">{s.role === "DECIDE" ? t("mine.decider") : t("mine.approver")}</span>
                <b>{s.name}</b>
                <div className="muted small">
                  {t(`mine.step.${stepStatus(s, i)}`)}
                  {s.actedAt && ` · ${fmtDateTime(s.actedAt, locale)}`}
                </div>
                {s.comment && <div className="small pre-wrap">{s.comment}</div>}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="modal-foot">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>{t("common.close")}</button>
      </div>
    </dialog>
  );
}
