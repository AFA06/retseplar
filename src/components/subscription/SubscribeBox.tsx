"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Send } from "lucide-react";
import { cancelSubscription, startSubscription } from "@/app/subscriptions/actions";
import { openTelegram } from "@/components/order/TelegramCheckout";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";

/** A person's membership of one creator, already formatted on the server. */
export interface SubscriptionView {
  endsText: string | null;
  canRenew: boolean;
  pending: { code: string; amountText: string; expiresText: string } | null;
}

interface Props {
  creatorId: string;
  creatorName: string;
  /** Monthly price, or null when the creator does not offer memberships. */
  priceText: string | null;
  isLoggedIn: boolean;
  /** Where to come back to after signing up. */
  returnTo: string;
  mine: SubscriptionView | null;
}

const BENEFITS = ["sub.benefit.recipes", "sub.benefit.community", "sub.benefit.challenges"];

/** Join, wait for confirmation, or see how long the membership runs. Paid in the creator's Telegram chat, like recipes. */
export function SubscribeBox({ creatorId, creatorName, priceText, isLoggedIn, returnTo, mine }: Props) {
  const t = useT();
  const router = useRouter();
  const [share, setShare] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const active = !!mine?.endsText;
  const pending = mine?.pending ?? null;
  if (!priceText && !active && !pending) return null;

  const start = async () => {
    setBusy(true);
    setError(null);
    const result = await startSubscription(creatorId, share);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    openTelegram(result.link);
    router.refresh();
  };
  const cancel = async () => {
    setBusy(true);
    await cancelSubscription(creatorId);
    setBusy(false);
    router.refresh();
  };

  return (
    <section id="membership" aria-labelledby="membership-title" className="scroll-mt-24 rounded-[1.75rem] border border-amber-700/50 bg-clay-100/50 p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="membership-title" className="text-2xl font-medium text-amber-950 sm:text-3xl">{t("sub.with", { name: creatorName })}</h2>
        {priceText && !active && <p className="font-serif text-2xl font-medium text-amber-800">{t("sub.perMonth", { price: priceText })}</p>}
      </div>
      {active && <p className="mt-3 flex items-center gap-2 font-medium text-sage-700"><Check className="h-5 w-5" aria-hidden="true" />{t("sub.activeUntil", { date: mine!.endsText! })}</p>}
      {!active && (
        <ul className="mt-4 space-y-2 text-amber-900">
          {BENEFITS.map((b) => <li key={b} className="flex gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-sage-600" aria-hidden="true" />{t(b)}</li>)}
        </ul>
      )}

      {pending ? (
        <div className="mt-5 space-y-3">
          <p className="text-amber-950">
            {t("sub.waiting", { name: creatorName })} {pending.amountText} · <span className="rounded bg-amber-200 px-1.5 py-0.5 font-mono">{pending.code}</span>
          </p>
          <p className="text-sm text-amber-900">{t("order.safety", { name: creatorName })}</p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" loading={busy} onClick={start}><Send className="h-4 w-4" aria-hidden="true" />{t("order.openChat")}</Button>
            <Button size="lg" variant="ghost" disabled={busy} onClick={cancel}>{t("order.cancel")}</Button>
          </div>
          <p className="text-sm text-amber-600">{t("order.expires", { date: pending.expiresText })}</p>
        </div>
      ) : !isLoggedIn ? (
        <Button asChild size="lg" className="mt-6"><Link href={`/auth/signup?next=${encodeURIComponent(returnTo)}`}>{t("sub.signIn")}</Link></Button>
      ) : priceText && (!active || mine?.canRenew) ? (
        <div className="mt-5 space-y-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-amber-900">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-clay-400" />
            <span>{t("order.dialog.share", { name: creatorName })}</span>
          </label>
          <Button size="lg" loading={busy} onClick={start}><Send className="h-4 w-4" aria-hidden="true" />{active ? t("sub.renew") : t("sub.join")}</Button>
          <p className="text-sm text-amber-600">{t("sub.hint", { name: creatorName })}</p>
        </div>
      ) : null}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
    </section>
  );
}
