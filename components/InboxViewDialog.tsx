"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/Toast";
import { actOnItemAction, getDetailAction, type InboxViewDetail } from "@/lib/actions";
import { fmtDateTime, fmtNum, fmtStampDate } from "@/lib/format";
import { FileList } from "@/components/MyRequestRows";
import { hasOrigin } from "@/lib/portal-state";
import type { InboxRow, RouteStep } from "@/lib/store";
import TemplatePreviewDialog from "./TemplatePreviewDialog";

/** Giới hạn độ dài ý kiến / lý do (khớp lib/actions.ts) */
const COMMENT_MAX = 500;

/**
 * Hộp thoại 詳細 của một việc. Chỉ dùng các trường chung của hộp việc (không có phần riêng của từng hệ thống)
 * nên mọi hệ thống nguồn hiển thị giống nhau. Việc xử lý được: ô ý kiến dưới tờ đơn, nút Trả lại / Xác nhận / Phê duyệt
 * gửi ngay với ý kiến đó (không mở thêm hộp thoại; Trả lại bắt buộc có ý kiến). Quyền và trạng thái do hệ thống nguồn kiểm tra.
 */
export default function InboxViewDialog({ row, onClose }: { row: InboxRow; onClose: () => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Lỗi nằm ở chính ô ý kiến (thiếu lý do trả lại) → tô đỏ ô; lỗi khác (kết nối, bị từ chối) chỉ hiện dòng báo
  const [commentInvalid, setCommentInvalid] = useState(false);
  const [pending, start] = useTransition();
  // Nút vừa bấm (hiện "Đang xử lý…" trên đúng nút đó)
  const [busy, setBusy] = useState<"approve" | "return" | null>(null);

  const [detail, setDetail] = useState<InboxViewDetail | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    let alive = true;
    getDetailAction(row.id).then((r) => alive && setDetail(r), () => alive && setDetail({ route: [], lines: [], files: [], portal: null }));
    return () => {
      alive = false;
    };
  }, [row.id]);

  const act = (action: "approve" | "return") => {
    const isReturn = action === "return";
    if (isReturn && !comment.trim()) {
      setError(t("inbox.act.reasonRequired"));
      setCommentInvalid(true);
      commentRef.current?.focus();
      return;
    }
    setBusy(action);
    start(async () => {
      setError(null);
      setCommentInvalid(false);
      try {
        const res = await actOnItemAction(row.id, action, comment);
        if (res.ok) {
          toast({ kind: "ok", text: isReturn ? t("inbox.act.toastReturned", { code: row.code }) : t(`inbox.act.toast${row.role}`, { code: row.code }) });
          ref.current?.close();
        } else {
          setError(res.error);
          setCommentInvalid(res.commentError === true);
          toast({ kind: "error", text: res.error });
        }
        // Thành công hoặc việc đã đổi ở hệ thống gốc: làm mới danh sách phía sau hộp thoại
        router.refresh();
      } catch (e) {
        // Mất mạng / server hộp việc không trả lời: giữ hộp thoại + ý kiến đã nhập, báo ngay trong hộp (không để lỗi làm sập cả trang).
        // Không làm mới danh sách lúc này (cũng sẽ lỗi); người dùng bấm lại hoặc tải lại trang khi có mạng
        console.error("[inbox] actOnItemAction failed", e);
        setError(t("inbox.act.networkError"));
        toast({ kind: "error", text: t("inbox.act.networkError") });
      } finally {
        setBusy(null);
      }
    });
  };

  // Đề nghị tạo trên hộp việc: không có hệ thống gốc → không có nút Mở
  const openLink = hasOrigin(row.system) && (
    <a className={`btn va-open${row.status === "PENDING" && !row.canAct ? " btn-primary" : ""}`} href={row.href} target="_blank" rel="noreferrer">
      {t("common.openOriginal")}
      <span aria-hidden="true"> ↗</span>
    </a>
  );

  // Chưa có dòng hàng từ hệ thống nguồn: hiện một dòng tóm tắt từ tiêu đề
  const lines = detail === null ? null : detail.lines.length > 0 ? detail.lines : [{ name: row.title, qty: row.totalQty ?? 0, reason: null }];
  const route = detail?.route ?? [];
  // Thứ tự cột ký như biểu mẫu giấy: 承認 (phê duyệt) rồi 確認 (xác nhận)
  const stampRoles = (["DECIDE", "CONFIRM"] as const).filter((r) => route.length === 0 || route.some((s) => s.role === r));
  const intro = row.type === "IN" ? "introIn" : "introOut";
  const isPortal = !hasOrigin(row.system);

  return (
    <dialog
      ref={ref}
      className="modal modal-wide modal-light"
      aria-labelledby="inbox-view-title"
      // React chuyển sự kiện close của hộp thoại con (Xem mẫu trước) lên đây: chỉ đóng khi chính hộp thoại này đóng
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        // Đang gửi: không đóng bằng Esc để không mất kết quả
        if (pending) e.preventDefault();
      }}
      // Bấm ra ngoài hộp thoại (vào phần nền) để đóng; không đóng khi đang gửi hoặc đã nhập ý kiến (tránh mất chữ do lỡ tay)
      onClick={(e) => {
        if (e.target === ref.current && !pending && !comment.trim()) ref.current?.close();
      }}
    >
      <div className="modal-head">
        <h2 id="inbox-view-title">{t("inbox.view.title", { code: row.code })}</h2>
        <p className="muted">
          {row.systemName[locale]} · <span className={`pill pill-${row.priority.toLowerCase()}`}>{t(`priority.${row.priority}`)}</span>
          {row.status !== "PENDING" && ` · ${t(`inbox.status.${row.status}`)}`}
          {row.actedAt && ` · ${fmtDateTime(row.actedAt, locale)}`} · {t("inbox.table.colSubmitted")}: {fmtDateTime(row.submittedAt, locale)}
        </p>
      </div>

      <div className="paper">
        <p className="paper-applicant">
          <span>{t("inbox.view.paper.applicant")} <span aria-hidden="true" className="paper-arrow" /></span>
          <span className="paper-name">{row.requesterName}</span>
        </p>
        {isPortal ? (
          // Đề nghị tạo trên hộp việc: cùng cách trình bày với màn hình người gửi (自分の申請 → 表示), không phải mẫu phiếu xuất kho
          <>
            <p className="paper-intro">{t("mine.paper.lead")}</p>
            <table className="paper-table paper-kv paper-subject">
              <tbody>
                <tr><th scope="row">{t("mine.paper.subject")}</th><td>{detail?.portal?.subject ?? row.title}</td></tr>
              </tbody>
            </table>
            <div className="paper-box">
              <span className="paper-box-lbl">{t("mine.detail")}</span>
              {detail === null
                ? <p className="muted" role="status">{t("inbox.view.loading")}</p>
                : <p className="pre-wrap">{detail.portal?.detail ?? detail.lines[0]?.reason}</p>}
            </div>
          </>
        ) : (
          <>
            <p className="paper-intro">{t(`inbox.view.paper.${intro}`)}</p>

            <table className="paper-table">
              <thead>
                <tr>
                  <th scope="col">{t("inbox.view.paper.colName")}</th>
                  <th scope="col" className="paper-qty">{t("inbox.view.paper.colQty")}</th>
                  <th scope="col">{t("inbox.view.paper.colReason")}</th>
                </tr>
              </thead>
              <tbody>
                {lines === null ? (
                  <tr><td colSpan={3} className="muted" role="status">{t("inbox.view.loading")}</td></tr>
                ) : (
                  lines.map((l, i) => (
                    <tr key={i}>
                      <td>{l.name}</td>
                      <td className="paper-qty">{fmtNum(l.qty, locale)}</td>
                      <td>{l.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </>
        )}

        {detail && detail.files.length > 0 && (
          <div className="paper-box">
            <span className="paper-box-lbl">{t("mine.files")}</span>
            <FileList files={detail.files} />
          </div>
        )}

        <table className="paper-stamps">
          <thead>
            <tr>{stampRoles.map((r) => <th key={r} scope="col">{t(`roles.${r}`)}</th>)}</tr>
          </thead>
          <tbody>
            <tr>
              {stampRoles.map((r) => (
                <td key={r}>
                  {route.filter((s) => s.role === r).map((s) => <Stamp key={s.stepNo} step={s} sealLabel={t(`inbox.view.seal.${s.status === "DONE" ? "DONE" : "RETURNED"}`)} />)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {row.canAct && (
        <div className="view-comment">
          <label className="field-label" htmlFor="view-comment">{t("inbox.act.commentLabel")}</label>
          <textarea
            id="view-comment"
            ref={commentRef}
            className="textarea"
            maxLength={COMMENT_MAX}
            value={comment}
            disabled={pending}
            aria-invalid={commentInvalid || undefined}
            aria-describedby={error ? "view-comment-error" : undefined}
            onChange={(e) => {
              setComment(e.target.value);
              if (error) setError(null);
              setCommentInvalid(false);
            }}
          />
          {error && <p id="view-comment-error" className="form-error" role="alert">{error}</p>}
        </div>
      )}

      <div className="modal-foot view-foot">
        {/* Hàng 1 bên trái: mẫu đề nghị Excel của hệ thống nguồn (xem trước + Xuất mẫu), ở mọi trạng thái */}
        {row.canExport ? <button type="button" className="btn" onClick={() => setPreviewOpen(true)}>{t("inbox.template.previewBtn")}</button> : <span />}
        {/*
          Lưới 3 cột bằng nhau, co theo nội dung (bên phải):
          hàng 1 = Mở hệ thống gốc trải 2 cột cuối → rộng đúng Trả lại + khoảng cách + Xác nhận;
          hàng 2 = Đóng, Trả lại, Xác nhận (không có quyền xử lý: chỉ Đóng ở cột cuối).
          Không có nút Mở (đề nghị tạo trên hộp việc) → chỉ còn một hàng
        */}
        <div className="view-actions">
          {openLink}
          <button type="button" className={`btn${row.canAct ? "" : " va-last"}`} disabled={pending} onClick={() => ref.current?.close()}>{t("common.close")}</button>
          {row.canAct && (
            <>
              <button type="button" className="btn btn-danger" disabled={pending} aria-busy={busy === "return" || undefined} onClick={() => act("return")}>
                {pending && busy === "return" ? t("inbox.act.processing") : t("inbox.act.returnBtn")}
              </button>
              <button type="button" className="btn btn-primary" disabled={pending} aria-busy={busy === "approve" || undefined} onClick={() => act("approve")}>
                {pending && busy === "approve" ? t("inbox.act.processing") : t(`roles.${row.role}`)}
              </button>
            </>
          )}
        </div>
      </div>
      {previewOpen && <TemplatePreviewDialog row={row} onClose={() => setPreviewOpen(false)} />}
    </dialog>
  );
}

/** Một bước trong ô ký: luôn hiện tên người duyệt; người đã xử lý (xong / trả lại) có thêm mộc + ngày, người chưa xử lý chưa có mộc / ngày như đơn giấy chưa ký. Bước đang chờ chính người xem: tên in đậm (CSS .is-mine) */
function Stamp({ step, sealLabel }: { step: RouteStep; sealLabel: string }) {
  const acted = step.status === "DONE" || step.status === "RETURNED";
  // Chỉ nổi bật khi đang chờ chính người xem; đã xử lý xong thì như ô bình thường
  const waitingMe = step.mine && step.status === "PENDING";
  return (
    <div className={waitingMe ? "stamp is-mine" : "stamp"} data-status={step.status} aria-current={waitingMe ? "step" : undefined}>
      {acted && <span className="seal">{sealLabel}</span>}
      <div className="stamp-name">{step.assigneeName ?? step.assignee}</div>
      {acted && <div className="stamp-date">{fmtStampDate(step.actedAt)}</div>}
    </div>
  );
}
