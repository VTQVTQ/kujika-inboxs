"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import ShinseiForm from "@/components/ShinseiForm";

const PLUS = "+";

/** Nút "+ Tạo đề nghị": bấm để mở màn hình tạo đề nghị mới trong hộp thoại; gửi xong hoặc hủy thì đóng */
export default function ShinseiCreate() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <span aria-hidden="true">{PLUS}</span> {t("mine.create")}
      </button>
      <dialog ref={ref} className="modal modal-xl" aria-labelledby="new-req-title" onClose={() => setOpen(false)}>
        <div className="modal-head">
          <h2 id="new-req-title">{t("shinsei.title")}</h2>
          <p className="muted">{t("shinsei.subtitle")}</p>
        </div>
        {/* Chỉ dựng form khi mở: mỗi lần mở là một form mới (tự nạp lại bản nháp nếu có) */}
        {open && <ShinseiForm onClose={() => setOpen(false)} />}
      </dialog>
    </>
  );
}
