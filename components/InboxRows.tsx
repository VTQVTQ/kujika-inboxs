"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { COLUMNS } from "@/app/(app)/viec-can-xu-ly/columns";
import { fmtDate, fmtNum } from "@/lib/format";
import { hasOrigin } from "@/lib/portal-state";
import type { InboxRow } from "@/lib/store";
import { useInboxSelection } from "./InboxSelection";
import InboxViewDialog from "./InboxViewDialog";

const norm = (s: string) => s.normalize("NFC").toLocaleLowerCase();

/**
 * Thân bảng việc cần xử lý. Nhấp đúp vào dòng (hoặc nút 詳細) mở hộp thoại 詳細 — nơi nhập ý kiến và Trả lại / Xác nhận / Phê duyệt;
 * "Mở" đưa sang hệ thống gốc ở tab mới. Xử lý hàng loạt: chọn dòng (InboxSelection).
 */
export default function InboxRows({ rows }: { rows: InboxRow[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const [viewing, setViewing] = useState<InboxRow | null>(null);

  const { selected, toggle, setPageRows, quick } = useInboxSelection();

  // Lọc nhanh trên lưới: so khớp (không phân biệt hoa thường) với chữ đang hiện ở các cột của dòng
  const visible = useMemo(() => {
    const needle = norm(quick.trim());
    if (!needle) return rows;
    return rows.filter((r) =>
      norm(
        [
          r.systemName[locale],
          r.code,
          r.title,
          t(`priority.${r.priority}`),
          r.requesterName,
          fmtDate(r.submittedAt, locale),
          t(`roles.${r.role}`),
          r.status !== "PENDING" ? `${t(`inbox.status.${r.status}`)} ${fmtDate(r.actedAt, locale)}` : "",
        ].join("\n"),
      ).includes(needle),
    );
  }, [rows, quick, locale, t]);

  // Chọn tất cả / thao tác hàng loạt chỉ áp dụng cho các dòng đang hiện
  useEffect(() => {
    setPageRows(visible.filter((r) => r.canAct));
  }, [visible, setPageRows]);

  return (
    <>
      <tbody>
        {visible.length === 0 && (
          <tr>
            <td colSpan={COLUMNS.length} className="empty">
              <strong>{t("inbox.empty.noneFiltered")}</strong>
              <span className="muted">{t("inbox.empty.quickHint")}</span>
            </td>
          </tr>
        )}
        {visible.map((r) => (
          <tr key={r.id} className="row-action" title={t("common.dblHint")} aria-selected={selected.has(r.id) || undefined} onDoubleClick={() => setViewing(r)}>
            <td className="col-check" onDoubleClick={(e) => e.stopPropagation()}>
              {r.canAct && <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r)} aria-label={t("inbox.bulk.selectRow", { code: r.code })} />}
            </td>
            <td>
              <div className="strong nowrap">{r.systemName[locale]}</div>
              <div className="mono muted small nowrap">{r.code}</div>
            </td>
            <td>
              <div className="cell-clip strong" title={r.title}>{r.title}</div>
              {r.lineCount !== null && r.totalQty !== null && (
                <div className="muted small">{t("inbox.table.lineSummary", { lines: fmtNum(r.lineCount, locale), qty: fmtNum(r.totalQty, locale) })}</div>
              )}
            </td>
            <td className="nowrap"><span className={`pill pill-${r.priority.toLowerCase()}`}>{t(`priority.${r.priority}`)}</span></td>
            <td className="nowrap">{r.requesterName}</td>
            <td className="nowrap">{fmtDate(r.submittedAt, locale)}</td>
            <td>
              {/* Vai trò không xuống dòng; dòng "Đã xử lý · ngày" (tab Tôi đã xử lý) được xuống dòng để bảng không phải cuộn ngang */}
              <div className="nowrap">{t(`roles.${r.role}`)}</div>
              {r.status !== "PENDING" && <div className="muted small">{t(`inbox.status.${r.status}`)} · {fmtDate(r.actedAt, locale)}</div>}
            </td>
            <td className="right nowrap">
              {/*
                Hai hàng, 2 nút rộng bằng nhau: 詳細 (xem + nhập ý kiến + xử lý) ở trên, Mở ở hệ thống gốc ở dưới.
                Nút chính (tô màu) = việc người dùng cần làm tiếp: xử lý được → 詳細; đang chờ nhưng chỉ xử lý được ở hệ thống gốc → Mở.
                Đề nghị tạo trên hộp việc (không có hệ thống gốc): hàng dưới để trống bằng ô giữ chỗ ẩn cùng nhãn,
                để 詳細 vẫn ở hàng trên và rộng bằng các dòng khác
              */}
              <div className="row-actions">
                <button type="button" className={`btn btn-sm${r.canAct ? " btn-primary" : ""}`} onClick={() => setViewing(r)}>{t("common.detail")}</button>
                {hasOrigin(r.system) ? (
                  <a className={`btn btn-sm${r.status === "PENDING" && !r.canAct ? " btn-primary" : ""}`} href={r.href} target="_blank" rel="noreferrer">
                    {t("common.openOriginal")}
                    <span aria-hidden="true"> ↗</span>
                  </a>
                ) : (
                  <span className="btn btn-sm row-actions-spacer" aria-hidden="true">
                    {t("common.openOriginal")}
                    <span> ↗</span>
                  </span>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
      {/* Hộp thoại đưa ra document.body: <dialog> không được nằm trong <table> (lỗi hydration). Chỉ render sau khi bấm nên không có ở bản render server */}
      {viewing && createPortal(<InboxViewDialog row={viewing} onClose={() => setViewing(null)} />, document.body)}
    </>
  );
}
