"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const ITEMS = [
  { href: "/tao-de-nghi", key: "create", icon: "M12 5v14M5 12h14" },
  { href: "/viec-can-xu-ly", key: "inbox", icon: "M4 13h4l2 3h4l2-3h4M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" },
] as const;

const STORE_KEY = "sidebar-collapsed";

/** Menu trái: thu gọn thành cột biểu tượng (nhớ lựa chọn); màn hẹp thì trượt ra, phủ lên nội dung */
export default function AppSidebar({ title, footer }: { title: string; footer: React.ReactNode }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORE_KEY) === "1");
    } catch {}
  }, []);
  // Chuyển trang thì đóng menu trên màn hẹp
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(STORE_KEY, next ? "1" : "0");
    } catch {}
  };

  return (
    <>
      <button type="button" className="btn btn-sm menu-btn" aria-label={t("open")} aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
      </button>
      {mobileOpen && <div className="side-scrim" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
      <aside className={`side${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-open" : ""}`}>
        <div className="side-head">
          <span className="brand">{title}</span>
          <button type="button" className="btn btn-sm side-toggle" aria-label={collapsed ? t("expand") : t("collapse")} aria-expanded={!collapsed} onClick={toggle}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
            </svg>
          </button>
        </div>
        <nav className="side-nav" aria-label={t("label")}>
          {ITEMS.map((i) => (
            <Link key={i.href} href={i.href} className="side-link" aria-current={pathname.startsWith(i.href) ? "page" : undefined} title={collapsed ? t(i.key) : undefined}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={i.icon} /></svg>
              <span className="side-label">{t(i.key)}</span>
            </Link>
          ))}
        </nav>
        <div className="side-foot">{footer}</div>
      </aside>
    </>
  );
}
