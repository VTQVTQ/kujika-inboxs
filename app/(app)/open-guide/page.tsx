import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("openGuide"))("title") };
}

const STEPS = ["step1", "step2", "step3"] as const;

/** Hướng dẫn cài trình mở tệp rvsc-open:// trên máy client (nội dung vi / ja theo ngôn ngữ đang chọn) */
export default async function OpenGuidePage() {
  const t = await getTranslations("openGuide");
  return (
    <>
      <header className="page-header">
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </header>
      <div className="card">
        <div className="guide">
          <h2 className="sec-title">{t("stepsTitle")}</h2>
          <ol className="file-list">
            {STEPS.map((s) => <li key={s}>{t(s)}</li>)}
          </ol>
          <p className="muted small">{t("note")}</p>
        </div>
      </div>
    </>
  );
}
