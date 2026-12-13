import { BottomNav } from "@/components/layout/NavLinks";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getT } from "@/i18n/server";
import { NAVIGATION_LINKS, PLATFORM_CONFIG } from "@/lib/constants";
import { getCurrentUser } from "@/server/auth";

export async function SiteShell({ children }: { children: React.ReactNode }) {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  const tabs = [
    ...NAVIGATION_LINKS.public.map((l) => ({ href: l.href, label: t(l.label) })),
    user ? { href: PLATFORM_CONFIG.urls.account, label: t("nav.kitchenShort") } : { href: PLATFORM_CONFIG.urls.login, label: t("nav.login") },
  ];
  return (
    <>
      <SiteHeader />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <BottomNav items={tabs} label={t("nav.mobile")} />
    </>
  );
}
