"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { buildOpenUrl, OPEN_GUIDE_PATH, type OpenMethod } from "@/lib/rvscOpen";

/** Sau khi bấm, nếu trang không mất focus trong khoảng này thì coi như trình xử lý chưa được cài */
const NOT_INSTALLED_MS = 2000;

/**
 * Mở tệp / thư mục bằng đường dẫn mạng ngay trên máy của người bấm, qua giao thức rvsc-open:// (trình xử lý cài trên máy client).
 * Ứng dụng web không chạy lệnh nào trên máy chủ.
 */
export default function OpenFileButton({ method, link, children, className = "open-file" }: { method: OpenMethod; link: string; children: React.ReactNode; className?: string }) {
  const t = useTranslations("openFile");
  const [notInstalled, setNotInstalled] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  // Rời trang / gỡ nút: huỷ bộ đếm và các lắng nghe còn treo
  useEffect(() => () => stop.current?.(), []);

  const onClick = () => {
    stop.current?.();
    setNotInstalled(false);

    // Phát hiện "chưa cài trình xử lý" chỉ là ước đoán: khi trình xử lý (hoặc hộp thoại xác nhận của trình duyệt) mở ra thì trang
    // thường mất focus / bị ẩn; sau NOT_INSTALLED_MS mà trang vẫn giữ focus thì khả năng cao là chưa có ứng dụng nào nhận giao thức.
    const timer = window.setTimeout(() => {
      stop.current?.();
      setNotInstalled(true);
    }, NOT_INSTALLED_MS);
    const cancel = () => {
      window.clearTimeout(timer);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
      stop.current = null;
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    stop.current = cancel;

    window.location.href = buildOpenUrl(method, link);
  };

  return (
    <>
      <button type="button" className={className} onClick={onClick}>{children}</button>
      {notInstalled && (
        <span className="form-error small open-file-note" role="status">
          {t("notInstalled")} <Link href={OPEN_GUIDE_PATH}>{t("guide")}</Link>
        </span>
      )}
    </>
  );
}
