import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Send } from "lucide-react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { SiteShell } from "@/components/layout/SiteShell";
import { getT } from "@/i18n/server";
import { SUPPORT_TELEGRAM } from "@/lib/constants";
import { getCurrentUser } from "@/server/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("auth.forgotMeta"), robots: { index: false } };
}
export const dynamic = "force-dynamic";

/**
 * A forgotten password is reset by a person: the visitor writes to support on Telegram, support checks the account
 * and issues a temporary password in the admin panel, and the site makes them choose their own at the next sign-in.
 */
export default async function Page() {
  const t = await getT();
  if (await getCurrentUser()) redirect("/account");
  const username = `@${SUPPORT_TELEGRAM}`;
  const link = `https://t.me/${SUPPORT_TELEGRAM}?text=${encodeURIComponent(t("auth.forgotTgMessage"))}`;
  return (
    <SiteShell>
      <AuthScreen
        eyebrow={t("auth.forgotMeta")}
        title={<>{t("auth.forgotLead")} <em className="text-clay-400">{t("auth.forgotEm")}</em></>}
        note={t("auth.forgotNote")}
      >
        <ol className="mt-6 space-y-3 text-[0.95rem] text-amber-900">
          {[t("auth.forgotTgStep1", { username }), t("auth.forgotTgStep2"), t("auth.forgotTgStep3")].map((step, n) => (
            <li key={n} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-semibold text-amber-700" aria-hidden="true">{n + 1}</span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-amber-700 px-6 text-base font-semibold text-amber-50 transition-colors hover:bg-amber-800"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          {t("auth.forgotTgButton")}
        </a>
        <p className="mt-6 text-sm text-amber-900">
          <Link href="/auth/login" className="inline-flex min-h-11 items-center font-semibold text-amber-700 underline underline-offset-4 hover:text-amber-800">
            {t("auth.backToLogin")}
          </Link>
        </p>
      </AuthScreen>
    </SiteShell>
  );
}
