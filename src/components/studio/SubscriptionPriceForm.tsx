"use client";

import * as React from "react";
import { saveSubscriptionPrice, type PriceState } from "@/app/subscriptions/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { formatNumber } from "@/lib/format";
import { SUBSCRIPTION_PRICE } from "@/lib/subscription";

/** Turns the creator's membership on or off and sets its monthly price. */
export function SubscriptionPriceForm({ price }: { price: number | null }) {
  const t = useT();
  const [state, action, pending] = React.useActionState<PriceState, FormData>(saveSubscriptionPrice, {});
  const [on, setOn] = React.useState(price !== null);
  const [value, setValue] = React.useState(String(price ?? 29_000));
  const range = { min: formatNumber(SUBSCRIPTION_PRICE.min), max: formatNumber(SUBSCRIPTION_PRICE.max) };
  return (
    <form action={action} className="space-y-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-amber-950">
        <input type="checkbox" name="enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="h-5 w-5 accent-amber-700" />
        {t("sub.studio.enable")}
      </label>
      {on && (
        <div>
          <label htmlFor="sub-price" className="text-sm font-medium text-amber-950">{t("sub.studio.price")}</label>
          <input id="sub-price" name="price" type="number" required min={SUBSCRIPTION_PRICE.min} max={SUBSCRIPTION_PRICE.max} value={value} onChange={(e) => setValue(e.target.value)} className="mt-1.5 block min-h-12 w-full max-w-xs rounded-xl border border-amber-300 bg-amber-50 px-4 text-amber-950 focus:border-amber-950 focus:outline-none" />
          <p className="mt-1.5 text-sm text-amber-600">{t("sub.studio.range", range)}</p>
        </div>
      )}
      <Button type="submit" size="lg" loading={pending}>{t("common.save")}</Button>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm font-medium text-sage-700">{state.ok}</p>}
    </form>
  );
}
