import { getLocale, getTranslations } from "next-intl/server";
import AppSidebar from "@/components/AppSidebar";
import DevUserSwitcher from "@/components/DevUserSwitcher";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { ToastProvider } from "@/components/Toast";
import { isLocale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import { getAuthProvider } from "@/lib/auth-identity";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, t, tc, locale] = await Promise.all([getCurrentUser(), getTranslations("meta"), getTranslations("common"), getLocale()]);
  return (
    <div className="shell">
      <AppSidebar
        title={t("appTitle")}
        footer={
          <>
            <span className="user-chip">{user.display}</span>
            {isLocale(locale) && (
              <div className="side-sec">
                <span className="small muted">{tc("language")}</span>
                <LocaleSwitcher locale={locale} />
              </div>
            )}
            {getAuthProvider() === "dev" && <DevUserSwitcher account={user.account} />}
          </>
        }
      />
      <ToastProvider>
        <main className="content">{children}</main>
      </ToastProvider>
    </div>
  );
}
