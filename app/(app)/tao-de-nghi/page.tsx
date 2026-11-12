import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import MyRequestRows from "@/components/MyRequestRows";
import ShinseiCreate from "@/components/ShinseiCreate";
import { getCurrentUser } from "@/lib/auth";
import { listMyRequests } from "@/lib/portal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("mine"))("title") };
}

const COLS = ["colCode", "colSubject", "colPriority", "colRoute", "colSubmitted", "colActions"] as const;

/** Màn hình chính: danh sách đề nghị của bản thân; nút "+ Tạo đề nghị" mở màn hình tạo đề nghị mới */
export default async function MyRequestsPage() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("mine")]);
  const rows = (await listMyRequests(user.account)).map((r) => ({ ...r, submittedAt: r.submittedAt.toISOString() }));
  return (
    <>
      <header className="page-header page-actions">
        <div>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <ShinseiCreate />
      </header>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>{COLS.map((c) => <th key={c} scope="col" className={c === "colActions" ? "right" : undefined}>{t(c)}</th>)}</tr>
            </thead>
            {rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={COLS.length} className="empty">
                    <strong>{t("none")}</strong>
                    <span className="muted">{t("noneHint")}</span>
                  </td>
                </tr>
              </tbody>
            ) : (
              <MyRequestRows rows={rows} />
            )}
          </table>
        </div>
      </div>
    </>
  );
}
