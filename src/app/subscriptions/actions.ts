"use server";

import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import type { DecisionResult, FoundOrder } from "@/app/orders/actions";
import { db, schema } from "@/db";
import { getT } from "@/i18n/server";
import { formatPrice } from "@/lib/format";
import { isSubscriptionPrice } from "@/lib/subscription";
import { getCurrentUser } from "@/server/auth";
import { getCurrentCreator } from "@/server/creator";
import { WINDOW, allow } from "@/server/rate-limit";
import { keyedHash } from "@/server/security";
import { cancelSubscriptionRequest, grantSubscription, openSubscription, rejectSubscription, revokeSubscription, searchMemberOrders } from "@/server/subscriptions";

const uuid = z.string().uuid();

/** Buyer: opens a request for one month and returns the Telegram link. Price and message come from the server only. */
export async function startSubscription(creatorId: string, shareContact: boolean): Promise<{ ok: true; link: string } | { ok: false; error: string }> {
  const t = await getT();
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: t("order.err.signIn") };
  if (!uuid.safeParse(creatorId).success) return { ok: false, error: t("sub.err.unavailable") };
  if (!(await allow("order", keyedHash("user", user.id), 20, WINDOW.hour))) return { ok: false, error: t("auth.a.tooMany") };
  const result = await openSubscription(user, creatorId, { shareContact: shareContact === true, priceText: (amount, currency) => formatPrice(amount, currency, t) });
  if (!result.ok) return { ok: false, error: t(`sub.err.${result.error}`) };
  return result;
}

export async function cancelSubscription(creatorId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(creatorId).success) return;
  await cancelSubscriptionRequest(user.id, creatorId);
}

/* ───────────── creator ───────────── */

export interface PriceState {
  error?: string;
  ok?: string;
}

/** Turns memberships on at a price, or off. People who already paid keep their month either way. */
export async function saveSubscriptionPrice(_: PriceState, formData: FormData): Promise<PriceState> {
  const t = await getT();
  const ctx = await getCurrentCreator();
  if (!ctx) return { error: t("err.creatorMissing") };
  const on = formData.get("enabled") === "on";
  const price = Number(String(formData.get("price") ?? "").replace(/\s/g, ""));
  if (on && !isSubscriptionPrice(price)) return { error: t("sub.err.price") };
  await db.update(schema.creators).set({ subscriptionPrice: on ? price : null }).where(eq(schema.creators.id, ctx.creator.id));
  revalidatePath("/dashboard/members");
  revalidatePath(`/creators/${ctx.creator.slug}`);
  revalidateTag("recipes", { expire: 0 });
  return { ok: t("adm.saved") };
}

export async function searchMembers(query: string): Promise<{ items: FoundOrder[]; error?: string }> {
  const t = await getT();
  const ctx = await getCurrentCreator();
  if (!ctx) return { items: [], error: t("order.err.signIn") };
  if (!(await allow("order-search", keyedHash("user", ctx.user.id), 20, WINDOW.minute))) return { items: [], error: t("auth.a.tooMany") };
  const items = await searchMemberOrders(ctx.creator.id, String(query ?? "").trim().slice(0, 40));
  return { items: items.map((o) => ({ id: o.id, code: o.code, status: o.status, buyerName: o.buyerName, buyerPhone: o.buyerPhone, amount: o.amount, currency: o.currency, recipeTitle: t("sub.title"), createdAt: o.createdAt.toISOString(), confirmedAt: o.confirmedAt?.toISOString() ?? null })) };
}

export async function decideSubscription(id: string, decision: "grant" | "reject"): Promise<DecisionResult> {
  const t = await getT();
  const ctx = await getCurrentCreator();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: t("order.err.signIn") };
  if (!(await allow("order-decide", keyedHash("user", ctx.user.id), 60, WINDOW.hour))) return { ok: false, error: t("auth.a.tooMany") };
  const done = decision === "grant" ? await grantSubscription(ctx.creator.id, ctx.user.id, id) : await rejectSubscription(ctx.creator.id, id);
  revalidatePath("/dashboard/members");
  return done ? { ok: true } : { ok: false, error: t("order.err.stale") };
}

export async function revokeMember(id: string, reason: string): Promise<DecisionResult> {
  const t = await getT();
  const ctx = await getCurrentCreator();
  const clean = String(reason ?? "").trim().slice(0, 200);
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: t("order.err.signIn") };
  if (clean.length < 3) return { ok: false, error: t("order.err.reason") };
  const done = await revokeSubscription(ctx.creator.id, id, clean);
  revalidatePath("/dashboard/members");
  return done ? { ok: true } : { ok: false, error: t("order.err.stale") };
}
