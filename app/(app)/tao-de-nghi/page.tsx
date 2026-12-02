import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import MyRequests from "@/components/MyRequestRows";
import ShinseiForm from "@/components/ShinseiForm";
import { getCurrentUser } from "@/lib/auth";
import { listMyRequests, listPortalApprovers } from "@/lib/portal";
import { fileViews } from "@/lib/portal-files";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shinsei"))("title") };
}

const PATH = "/tao-de-nghi";

/** Tạo đề nghị: hai tab con "Tạo mới" (form) và "Đề nghị của tôi" (?tab=mine) */
export default async function ShinseiPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const mine = (await searchParams).tab === "mine";
  const [user, t, ts] = await Promise.all([getCurrentUser(), getTranslations("mine"), getTranslations("shinsei")]);
  const [mineRows, approvers] = await Promise.all([listMyRequests(user.account), mine ? Promise.resolve([]) : listPortalApprovers(user.account)]);
  const rows = mineRows.map(({ files, ...r }) => ({ ...r, submittedAt: r.submittedAt.toISOString(), fileViews: fileViews({ files }) }));
  return (
    <>
      <header className="page-header">
        <h1>{ts("title")}</h1>
        {!mine && <p>{ts("subtitle")}</p>}
      </header>
      <nav className="tabs sub-tabs" aria-label={t("tabsLabel")}>
        <Link href={PATH} className="tab" aria-current={mine ? undefined : "page"}>{t("tabNew")}</Link>
        <Link href={`${PATH}?tab=mine`} className="tab" aria-current={mine ? "page" : undefined}>
          {t("tabMine")} <span className="tab-count">{rows.length}</span>
        </Link>
      </nav>
      {mine ? <MyRequests rows={rows} /> : <ShinseiForm people={approvers} />}
    </>
  );
}
