import { getTranslations } from "next-intl/server";
import AppSidebar from "@/components/AppSidebar";
import DevUserSwitcher from "@/components/DevUserSwitcher";
import { ToastProvider } from "@/components/Toast";
import UserMenu from "@/components/UserMenu";
import { getCurrentUser } from "@/lib/auth";
import { getAuthProvider } from "@/lib/auth-identity";
import { FEEDBACK_MAX, isFeedbackAdmin } from "@/lib/feedback";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("meta")]);
  return (
    <div className="shell">
      <AppSidebar
        title={t("appTitle")}
        footer={
          <>
            <div className="side-user">
              <span className="user-chip">{user.display}</span>
              <UserMenu max={FEEDBACK_MAX} isFeedbackAdmin={isFeedbackAdmin(user.account)} />
            </div>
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
