"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Combobox from "@/components/Combobox";
import { useToast } from "@/components/Toast";
import type { Person } from "@/app/(app)/shinsei/types";
import { submitShinseiAction } from "@/lib/actions";
import { fileRejection, MAX_FILE_BYTES } from "@/lib/portal-upload-rules";

const PRIORITIES = ["MEDIUM", "LOW", "HIGH"] as const;
type Priority = (typeof PRIORITIES)[number];
const DRAFT_KEY = "shinsei-draft-v1";
const STAR = "*";
const MINE_HREF = "/tao-de-nghi?tab=mine";
/** Luồng ban đầu: một Decider, chưa chọn người ("" = chưa chọn) */
const DEFAULT_ROUTE: string[] = [""];

type Draft = { subject: string; detail: string; priority: Priority; route: string[]; custom: boolean; savedAt?: string };

/**
 * Nhập tiêu đề + nội dung, chỉnh luồng duyệt (Approver… → Decider), lưu nháp hoặc gửi.
 * people = người có thể chọn vào luồng (mọi tài khoản đang hoạt động trong rvsc_acc_db, đã bỏ chính người gửi, đã sắp thứ tự);
 * server kiểm tra lại khi gửi.
 */
export default function ShinseiForm({ people }: { people: Person[] }) {
  const t = useTranslations("shinsei");
  const tp = useTranslations("priority");
  const toast = useToast();
  const router = useRouter();

  const [subject, setSubject] = useState("");
  const [detail, setDetail] = useState("");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [file, setFile] = useState<File | null>(null);
  // Lỗi tệp hiện ngay dưới ô 添付ファイル (toast nằm góc dưới, che mất nút 下書き保存 / 申請する)
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [route, setRoute] = useState<string[]>(DEFAULT_ROUTE);
  const [custom, setCustom] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const [pending, start] = useTransition();

  // Mở lại bản nháp đã lưu (nếu có)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Draft;
      setSubject(d.subject ?? "");
      setDetail(d.detail ?? "");
      setPriority(d.priority ?? "MEDIUM");
      // Người trong nháp không còn trong danh sách (đã khóa / đổi nhóm) → để trống cho người dùng chọn lại
      if (d.custom && Array.isArray(d.route) && d.route.length) { setRoute(d.route.map((id) => (people.some((p) => p.id === id) ? id : ""))); setCustom(true); }
      setDraftNote(t("draftOpened", { time: d.savedAt ?? "" }));
    } catch { /* nháp hỏng: bỏ qua */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gợi ý theo thứ tự server đã sắp (group-admin trước, rồi người vào lâu nhất, rồi tên)
  const options = useMemo(() => people.map((p) => ({ id: p.id, label: p.name })), [people]);
  const last = route.length - 1;
  const dup = new Set(route.filter((x, i) => x && route.indexOf(x) !== i));
  const errors = { subject: !subject.trim(), detail: !detail.trim(), route: route.some((x) => !x) };
  const changeRoute = (next: string[]) => { setRoute(next); setCustom(true); };
  const move = (i: number, d: -1 | 1) => { const a = [...route]; [a[i], a[i + d]] = [a[i + d], a[i]]; changeRoute(a); };
  const addApprover = () => {
    const a = [...route];
    a.splice(Math.max(0, a.length - 1), 0, ""); // thêm Approver (chưa chọn người) ngay trước Decider
    changeRoute(a);
  };

  const clearFile = () => {
    setFile(null);
    if (fileInput.current) fileInput.current.value = ""; // chọn lại đúng tệp vừa xóa vẫn kích hoạt onChange
  };
  // Báo lỗi sớm: server vẫn kiểm tra lại. Tệp không hợp lệ thì bỏ chọn
  const pickFile = (f: File | null) => {
    setFileError(null);
    if (!f) { setFile(null); return; }
    const reject = fileRejection(f.name);
    if (reject) { setFileError(t(reject === "noExt" ? "fileNoExt" : "fileBlocked", { name: f.name })); clearFile(); return; }
    if (f.size > MAX_FILE_BYTES) { setFileError(t("fileTooBig", { name: f.name, mb: MAX_FILE_BYTES / 1024 / 1024 })); clearFile(); return; }
    setFile(f);
  };

  const saveDraft = () => {
    const d = new Date();
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ subject, detail, priority, route, custom, savedAt: time } satisfies Draft)); } catch { /* đầy bộ nhớ */ }
    setDraftNote(t("draftSaved", { time }));
  };
  const dropDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* bỏ qua */ }
    setSubject(""); setDetail(""); setPriority("MEDIUM"); setRoute(DEFAULT_ROUTE); setCustom(false); setSubmitted(false);
    setDraftNote(t("draftDropped"));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.subject || errors.detail || errors.route) return;
    if (dup.size) { toast({ kind: "warn", text: t("route.dup") }); return; }
    start(async () => {
      const fd = new FormData();
      fd.set("data", JSON.stringify({ subject, detail, priority, route }));
      if (file) fd.append("files", file);
      const res = await submitShinseiAction(fd);
      if (!res.ok) { toast({ kind: "error", text: res.error }); return; }
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* bỏ qua */ }
      toast({ kind: "ok", text: t("toastSent", { code: res.code, name: res.firstName }) });
      router.push(MINE_HREF); // sang tab "Đề nghị của tôi"
    });
  };

  return (
    <form className="card shinsei" onSubmit={submit} noValidate>
      <section className="shinsei-sec">
        <h2 className="sec-title">{t("section")}</h2>
        <div className="form-grid">
          <div className="field span">
            <label htmlFor="f-subject" className="field-label">{t("fields.subject")}<span className="req" aria-hidden="true"> {STAR}</span></label>
            <input id="f-subject" className="input" value={subject} maxLength={120} placeholder={t("fields.subjectPlaceholder")}
              aria-invalid={(submitted && errors.subject) || undefined} onChange={(e) => setSubject(e.target.value)} />
            {submitted && errors.subject && <span className="form-error small">{t("required")}</span>}
          </div>
          <div className="field span">
            <label htmlFor="f-detail" className="field-label">{t("fields.detail")}<span className="req" aria-hidden="true"> {STAR}</span></label>
            <textarea id="f-detail" className="textarea" rows={4} value={detail}
              aria-invalid={(submitted && errors.detail) || undefined} onChange={(e) => setDetail(e.target.value)} />
            {submitted && errors.detail && <span className="form-error small">{t("required")}</span>}
          </div>
          <div className="field span">
            <label htmlFor="f-files" className="field-label">{t("fields.files")}</label>
            <div className="file-pick">
              <input id="f-files" ref={fileInput} type="file" aria-invalid={fileError !== null || undefined} aria-describedby={fileError ? "f-files-error" : undefined} onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
              {file && <button type="button" className="btn btn-sm" onClick={clearFile}>{t("fields.fileClear")}</button>}
            </div>
            <span className="muted small">{t("fields.filesHelp")}</span>
            {fileError && <p id="f-files-error" className="form-error small" role="alert">{fileError}</p>}
          </div>
          <div className="field">
            <label htmlFor="f-priority" className="field-label">{t("fields.priority")}</label>
            <select id="f-priority" className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{tp(p)}</option>)}
            </select>
          </div>
        </div>
        <div className="rt-field">
          <div className="rt-head">
            <span className="field-label" id="rt-lbl">{t("route.title")}</span>
            {custom && <button type="button" className="btn btn-sm" onClick={() => { setRoute(DEFAULT_ROUTE); setCustom(false); }}>{t("route.reset")}</button>}
          </div>
          <div className="rt-box" role="group" aria-labelledby="rt-lbl">
            <ol className="rt-list">
              <li className="rt-step is-done">
                <span className="rt-role">{t("route.initiator")}</span>
                <b>{t("route.you")}</b>
              </li>
              {route.map((id, i) => {
                const dec = i === last;
                const role = dec ? t("route.decider") : t("route.approver");
                return (
                  <li key={i} className={`rt-step${dec ? " is-dec" : ""}${dup.has(id) ? " is-dup" : ""}`}>
                    <div className="rt-line">
                      <span className="rt-role">{role}</span>
                      {!dec && (
                        <span className="rt-tools">
                          <button type="button" aria-label={t("route.up", { n: i + 1 })} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                          <button type="button" aria-label={t("route.down", { n: i + 1 })} disabled={i >= last - 1} onClick={() => move(i, 1)}>↓</button>
                          <button type="button" aria-label={t("route.remove", { n: i + 1 })} onClick={() => changeRoute(route.filter((_, j) => j !== i))}>×</button>
                        </span>
                      )}
                    </div>
                    {/* Ô nhập có gợi ý (gõ để lọc theo tên, chỉ chọn trong danh sách) — như ô chọn người ở Tuyến phê duyệt của kho */}
                    <Combobox
                      options={options}
                      value={id}
                      ariaLabel={`${role} ${i + 1}`}
                      placeholder={t("route.pick")}
                      noMatchText={t("route.noMatch")}
                      toggleLabel={t("route.toggle")}
                      invalid={submitted && !id}
                      onSelect={(o) => changeRoute(route.map((x, j) => (j === i ? o.id : x)))}
                    />
                  </li>
                );
              })}
            </ol>
            <button type="button" className="btn btn-sm" onClick={addApprover}>{t("route.add")}</button>
            {dup.size > 0 && <p className="form-error small" role="alert">{t("route.dup")}</p>}
            {people.length === 0 ? <p className="form-error small" role="alert">{t("route.none")}</p>
              : submitted && errors.route && <p className="form-error small" role="alert">{t("route.required")}</p>}
          </div>
        </div>
      </section>


      <div className="btn-row shinsei-actions">
        <span className="muted small draft-note" aria-live="polite">
          {draftNote}
          {draftNote && <> <button type="button" className="link-btn" onClick={dropDraft}>{t("draftDrop")}</button></>}
        </span>
        <button type="button" className="btn" onClick={saveDraft}>{t("saveDraft")}</button>
        <button type="submit" className="btn btn-primary" disabled={pending || people.length === 0}>{t("submit")}</button>
      </div>
    </form>
  );
}
