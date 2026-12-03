"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const GAP = 4; // khoảng cách danh sách – ô nhập
const EDGE = 8; // chừa mép màn hình
const MIN_WIDTH = 260;
const MAX_HEIGHT = 280;

export type ComboOption = { id: string; label: string; hint?: string };

/** Bỏ dấu, chữ thường — lọc gợi ý không phân biệt dấu / hoa thường (giống normalize của hệ thống kho) */
const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();

/**
 * Ô nhập có danh sách gợi ý (ARIA combobox), CHỈ CHỌN trong danh sách — theo components/ui/Combobox.tsx của hệ thống kho
 * (ô chọn người ở Cài đặt chung → Tuyến phê duyệt), lược bớt phần không dùng ở đây (nhập tự do, nhiều dòng, nút ✕).
 * - So khớp mục đang chọn theo id (hai người trùng tên hiển thị vẫn phân biệt được).
 * - Chữ gõ vào chỉ để lọc (không dấu, theo nhãn + gợi ý); giá trị chỉ đổi khi chọn một mục. Rời ô mà không chọn → giữ giá trị cũ.
 * - Mở bằng chuột / nút ▼ / phím ↓ luôn hiện ĐỦ danh sách kể cả khi ô đã có giá trị.
 * - Danh sách render ra body (position: fixed) để không bị khung cuộn cắt; ô nằm trong <dialog> thì render vào chính hộp thoại đó.
 */
export default function Combobox({
  value,
  options,
  onSelect,
  ariaLabel,
  placeholder,
  noMatchText,
  toggleLabel,
  className = "input",
  invalid = false,
  disabled = false,
}: {
  /** id của mục đang chọn ("" = chưa chọn) */
  value: string;
  options: ComboOption[];
  onSelect: (option: ComboOption) => void;
  ariaLabel: string;
  placeholder?: string;
  /** Câu hiện khi gõ mà không có mục nào khớp */
  noMatchText: string;
  /** Nhãn cho trình đọc màn hình của nút ▼ */
  toggleLabel: string;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  /** null = đang không gõ → hiện đủ danh sách */
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const q = query ? normalize(query) : "";
  const shown = !q ? options : options.filter((o) => normalize(`${o.label} ${o.hint ?? ""}`).includes(q));
  const selectedIndex = shown.findIndex((o) => o.id === value);
  const selectedLabel = options.find((o) => o.id === value)?.label ?? "";

  const show = () => {
    setQuery(null);
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
    setQuery(null);
    setActive(-1);
    setPos(null);
  };
  const choose = (o: ComboOption) => {
    onSelect(o);
    hide();
  };

  // Mở danh sách: đánh dấu mục đang chọn (nếu có)
  useEffect(() => {
    if (open && query === null) setActive(selectedIndex);
    // Chỉ khi vừa mở; gõ chữ tự đặt lại vị trí đánh dấu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Đặt danh sách dưới ô nhập (hết chỗ thì lên trên); đi theo khi cuộn trang, đổi cỡ cửa sổ
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const a = input.current?.getBoundingClientRect();
      if (!a) return;
      if (a.bottom < 0 || a.top > window.innerHeight) return hide();
      const width = Math.min(Math.max(a.width, MIN_WIDTH), window.innerWidth - 2 * EDGE);
      const left = Math.min(Math.max(EDGE, a.left), window.innerWidth - EDGE - width);
      const below = window.innerHeight - a.bottom - GAP - EDGE;
      const above = a.top - GAP - EDGE;
      const downward = below >= Math.min(MAX_HEIGHT, 160) || below >= above;
      const maxHeight = Math.min(MAX_HEIGHT, downward ? below : above);
      setPos({ top: downward ? a.bottom + GAP : a.top - GAP - maxHeight, left, width, maxHeight });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  // Giữ mục đang đánh dấu trong vùng nhìn thấy
  useEffect(() => {
    if (!open || active < 0) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      if (!shown.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 ? (step > 0 ? 0 : shown.length - 1) : (i + step + shown.length) % shown.length));
    } else if (e.key === "Enter" && open) {
      // Enter trong ô không gửi form: chọn mục đang đánh dấu (nếu có)
      e.preventDefault();
      if (active >= 0 && shown[active]) choose(shown[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      hide();
    } else if (e.key === "Tab") {
      hide();
    }
  };

  const listVisible = open;
  const activeId = listVisible && active >= 0 && shown[active] ? `${listId}-${active}` : undefined;

  return (
    <div className="combo">
      <input
        ref={input}
        className={className}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={listVisible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        // Đang gõ thì hiện chữ đang gõ (để lọc), còn lại hiện mục đã chọn
        value={query !== null ? query : selectedLabel}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(e.target.value ? 0 : -1);
          setOpen(true);
        }}
        onMouseDown={() => (open ? undefined : show())}
        onKeyDown={onKeyDown}
        onBlur={hide}
      />
      <button
        type="button"
        className="combo-toggle"
        tabIndex={-1}
        disabled={disabled}
        aria-label={toggleLabel}
        // Giữ focus ở ô nhập (không blur → không đóng ngay)
        onMouseDown={(e) => {
          e.preventDefault();
          input.current?.focus();
          if (open) hide();
          else show();
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {listVisible &&
        createPortal(
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className="combo-list"
            // Lần đo đầu: chưa có vị trí → ẩn để không nháy ở góc màn hình
            style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight } : { top: 0, left: 0, visibility: "hidden" }}
            // Bấm vào danh sách không làm ô nhập mất focus
            onMouseDown={(e) => e.preventDefault()}
          >
            {shown.map((o, i) => (
              <li
                key={o.id}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.id === value}
                className={i === active ? "is-active" : undefined}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
              >
                <span className="combo-label">{o.label}</span>
                {o.hint && <span className="combo-hint">{o.hint}</span>}
              </li>
            ))}
            {!shown.length && <li className="combo-empty" role="presentation">{noMatchText}</li>}
          </ul>,
          input.current?.closest("dialog") ?? document.body,
        )}
    </div>
  );
}
