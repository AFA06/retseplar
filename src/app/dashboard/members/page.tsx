import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader, Panel, StatTile } from "@/components/admin/ui";
import { MembersDesk } from "@/components/studio/MembersDesk";
import { SubscriptionPriceForm } from "@/components/studio/SubscriptionPriceForm";
import { getLocale, getT } from "@/i18n/server";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { getCurrentCreator } from "@/server/creator";
import { listMemberOrders, type MemberOrder } from "@/server/subscriptions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("studio.nav.members"), robots: { index: false } };
}
export const dynamic = "force-dynamic";

export default async function StudioMembersPage() {
  const [ctx, t, locale] = await Promise.all([getCurrentCreator(), getT(), getLocale()]);
  if (!ctx) notFound();
  const { creator } = ctx;
  const { pending, active, members, income30 } = await listMemberOrders(creator.id);
  const toDesk = ({ endsAt, ...o }: MemberOrder) => ({
    ...o,
    recipeTitle: t("sub.title"),
    createdAt: o.createdAt.toISOString(),
    confirmedAt: o.confirmedAt?.toISOString() ?? null,
    amountText: formatPrice(o.amount, o.currency, t),
    whenText: endsAt ? t("sub.until", { date: formatDate(endsAt, locale) }) : formatDate(o.createdAt, locale),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader eyebrow={t("adm.finance")} title={t("studio.nav.members")} description={t("sub.studio.desc")} />
      {!creator.telegramUsername && <p role="alert" className="rounded-2xl bg-clay-100 px-5 py-3 text-sm text-amber-950">{t("studio.ord.noTelegram")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile label={t("sub.studio.members")} value={formatNumber(members)} />
        <StatTile label={t("sub.studio.income")} value={formatPrice(income30, "UZS", t)} />
      </div>
      <Panel title={t("sub.studio.settings")} description={t("sub.studio.settingsNote")}><SubscriptionPriceForm price={creator.subscriptionPrice} /></Panel>
      <MembersDesk pending={pending.map(toDesk)} granted={active.map(toDesk)} />
    </div>
  );
}
