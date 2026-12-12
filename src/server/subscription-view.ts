import "server-only";
import type { SubscriptionView } from "@/components/subscription/SubscribeBox";
import type { Locale, TFunction } from "@/i18n/core";
import { formatDate, formatPrice } from "@/lib/format";
import { getMySubscription } from "@/server/subscriptions";

/** The person's membership of a creator, worded for the page. Null for visitors who are not signed in. */
export async function getSubscriptionView(user: { id: string } | null, creatorId: string, t: TFunction, locale: Locale): Promise<SubscriptionView | null> {
  if (!user) return null;
  const { endsAt, canRenew, pending } = await getMySubscription(user.id, creatorId);
  return {
    endsText: endsAt ? formatDate(endsAt, locale) : null,
    canRenew,
    pending: pending ? { code: pending.code, amountText: formatPrice(pending.amount, pending.currency, t), expiresText: formatDate(pending.expiresAt, locale) } : null,
  };
}
