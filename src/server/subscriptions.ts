import "server-only";
import { and, count, desc, eq, gt, inArray, lte, max, sql, sum } from "drizzle-orm";
import { db, schema } from "@/db";
import { isLocale, type Locale } from "@/i18n/core";
import { normalizePhone } from "@/lib/profile";
import { RENEW_WITHIN_DAYS } from "@/lib/subscription";
import { MAX_OPEN_ORDERS, ORDER_TTL_HOURS, newOrderCode, parseOrderCode, telegramLink, type StudioOrder } from "@/server/orders";

/**
 * Monthly memberships of one creator, paid the same way as recipes: the buyer pays in the creator's Telegram
 * chat and only the creator's confirmation counts. Each confirmed month is a row; nothing renews by itself.
 */

const s = schema.subscriptions;
const DAY_MS = 86_400_000;
const PREFIX = "SB-";

/** SB-7K4Q2P: the same alphabet as recipe orders, with its own prefix so the two are never mixed up. */
const toSubscriptionCode = (orderCode: string) => orderCode.replace(/^DM-/, PREFIX);

const activeNow = () => and(eq(s.status, "paid"), gt(s.endsAt, new Date()));

/** Does this person have a running membership of the creator? The one place a membership is checked. */
export async function hasActiveSubscription(userId: string, creatorId: string): Promise<boolean> {
  const [row] = await db.select({ id: s.id }).from(s).where(and(eq(s.userId, userId), eq(s.creatorId, creatorId), activeNow())).limit(1);
  return !!row;
}

export interface MySubscription {
  /** End of the last paid month, or null when there is no running membership. */
  endsAt: Date | null;
  canRenew: boolean;
  pending: { code: string; amount: number; currency: string; expiresAt: Date } | null;
}

export async function getMySubscription(userId: string, creatorId: string): Promise<MySubscription> {
  const mine = and(eq(s.userId, userId), eq(s.creatorId, creatorId));
  const [[active], [pending]] = await Promise.all([
    db.select({ endsAt: max(s.endsAt) }).from(s).where(and(mine, activeNow())),
    db.select({ code: s.orderCode, amount: s.amount, currency: s.currency, expiresAt: s.expiresAt }).from(s).where(and(mine, eq(s.status, "pending"), gt(s.expiresAt, new Date()))).limit(1),
  ]);
  const endsAt = active?.endsAt ?? null;
  return { endsAt, canRenew: !endsAt || endsAt.getTime() - Date.now() < RENEW_WITHIN_DAYS * DAY_MS, pending: pending ?? null };
}

export interface SubscribedCreator {
  creatorId: string;
  name: string;
  slug: string;
  avatarUrl: string | null;
  endsAt: Date;
}

/** The creators whose membership this person has right now, the next to run out first. */
export async function listMySubscriptions(userId: string): Promise<SubscribedCreator[]> {
  const rows = await db
    .select({ creatorId: schema.creators.id, name: schema.creators.name, slug: schema.creators.slug, avatarUrl: schema.creators.avatarUrl, endsAt: max(s.endsAt) })
    .from(s)
    .innerJoin(schema.creators, eq(schema.creators.id, s.creatorId))
    .where(and(eq(s.userId, userId), activeNow()))
    .groupBy(schema.creators.id)
    .orderBy(max(s.endsAt));
  return rows.map((r) => ({ ...r, endsAt: r.endsAt! }));
}

/* ───────────── buyer side ───────────── */

const MESSAGE: Record<Locale, (m: { price: string; code: string; name?: string; phone?: string }) => string[]> = {
  uz: (m) => ["Assalomu alaykum!", "Sizning oylik obunangizni olmoqchiman.", `Narxi: ${m.price} / oy`, `Buyurtma: ${m.code}`, m.name ? `Ism: ${m.name}` : "", m.phone ? `Telefon: ${m.phone}` : ""],
  ru: (m) => ["Здравствуйте!", "Хочу оформить вашу подписку на месяц.", `Цена: ${m.price} / месяц`, `Заказ: ${m.code}`, m.name ? `Имя: ${m.name}` : "", m.phone ? `Телефон: ${m.phone}` : ""],
  en: (m) => ["Hello!", "I'd like to join your monthly membership.", `Price: ${m.price} / month`, `Order: ${m.code}`, m.name ? `Name: ${m.name}` : "", m.phone ? `Phone: ${m.phone}` : ""],
  kz: (m) => ["Сәлеметсіз бе!", "Сіздің айлық жазылымыңызды алғым келеді.", `Бағасы: ${m.price} / ай`, `Тапсырыс: ${m.code}`, m.name ? `Аты: ${m.name}` : "", m.phone ? `Телефон: ${m.phone}` : ""],
};

export type SubscribeResult = { ok: true; link: string } | { ok: false; error: "unavailable" | "own" | "early" | "tooMany" };

/** Opens (or re-opens) the person's request for the next month and returns the Telegram link to pay through. */
export async function openSubscription(
  user: { id: string; name: string; phone: string | null },
  creatorId: string,
  options: { shareContact: boolean; priceText: (amount: number, currency: string) => string },
): Promise<SubscribeResult> {
  const [creator] = await db
    .select({ userId: schema.creators.userId, price: schema.creators.subscriptionPrice, telegram: schema.creators.telegramUsername, locale: schema.users.locale })
    .from(schema.creators)
    .leftJoin(schema.users, eq(schema.users.id, schema.creators.userId))
    .where(eq(schema.creators.id, creatorId))
    .limit(1);
  if (!creator?.price || !creator.telegram) return { ok: false, error: "unavailable" };
  if (creator.userId === user.id) return { ok: false, error: "own" };

  // Requests that ran out are closed first, so they neither count as open nor block a new one.
  await db.update(s).set({ status: "failed" }).where(and(eq(s.userId, user.id), eq(s.status, "pending"), lte(s.expiresAt, new Date())));
  const mine = await getMySubscription(user.id, creatorId);
  if (!mine.canRenew) return { ok: false, error: "early" };

  let order = mine.pending;
  if (!order) {
    const [{ open }] = await db.select({ open: count() }).from(s).where(and(eq(s.userId, user.id), eq(s.status, "pending")));
    if (open >= MAX_OPEN_ORDERS) return { ok: false, error: "tooMany" };
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      const [created] = await db
        .insert(s)
        .values({ userId: user.id, creatorId, orderCode: toSubscriptionCode(newOrderCode()), amount: creator.price, expiresAt: new Date(Date.now() + ORDER_TTL_HOURS * 3_600_000) })
        .onConflictDoNothing()
        .returning({ code: s.orderCode, amount: s.amount, currency: s.currency, expiresAt: s.expiresAt });
      // Nothing inserted: the code was taken, or a parallel tap already opened the request.
      order = created ?? (await getMySubscription(user.id, creatorId)).pending;
    }
    if (!order) return { ok: false, error: "unavailable" };
  }

  const locale = isLocale(creator.locale) ? creator.locale : "uz";
  const lines = MESSAGE[locale]({
    price: options.priceText(order.amount, order.currency),
    code: order.code,
    name: options.shareContact ? user.name : undefined,
    phone: options.shareContact ? (user.phone ?? undefined) : undefined,
  });
  return { ok: true, link: telegramLink(creator.telegram, lines.filter(Boolean).join("\n")) };
}

export async function cancelSubscriptionRequest(userId: string, creatorId: string): Promise<void> {
  await db.update(s).set({ status: "failed" }).where(and(eq(s.userId, userId), eq(s.creatorId, creatorId), eq(s.status, "pending")));
}

/* ───────────── creator side ───────────── */

const deskSelect = {
  id: s.id,
  code: s.orderCode,
  status: s.status,
  buyerName: schema.users.name,
  buyerPhone: schema.users.phone,
  amount: s.amount,
  currency: s.currency,
  createdAt: s.createdAt,
  confirmedAt: s.confirmedAt,
  endsAt: s.endsAt,
};

export type MemberOrder = Omit<StudioOrder, "recipeTitle"> & { endsAt: Date | null };

const deskQuery = () => db.select(deskSelect).from(s).innerJoin(schema.users, eq(schema.users.id, s.userId));
const openRequest = () => and(eq(s.status, "pending"), gt(s.expiresAt, new Date()));

export async function listMemberOrders(creatorId: string): Promise<{ pending: MemberOrder[]; active: MemberOrder[]; members: number; income30: number }> {
  const mine = eq(s.creatorId, creatorId);
  const [pending, active, [members], [income]] = await Promise.all([
    deskQuery().where(and(mine, openRequest())).orderBy(desc(s.createdAt)).limit(100),
    deskQuery().where(and(mine, activeNow())).orderBy(s.endsAt).limit(200),
    db.select({ n: sql<number>`count(distinct ${s.userId})`.mapWith(Number) }).from(s).where(and(mine, activeNow())),
    db.select({ total: sum(s.amount) }).from(s).where(and(mine, eq(s.status, "paid"), gt(s.confirmedAt, new Date(Date.now() - 30 * DAY_MS)))),
  ]);
  return { pending, active, members: members?.n ?? 0, income30: Number(income?.total ?? 0) };
}

/** Finds one buyer by exact code or full phone number, inside this creator's own requests only. */
export async function searchMemberOrders(creatorId: string, query: string): Promise<MemberOrder[]> {
  const code = parseOrderCode(query.trim().replace(/^sb-?(?=.{6}$)/i, ""));
  const phone = code ? null : normalizePhone(query);
  if (!code && !phone) return [];
  return deskQuery()
    .where(and(eq(s.creatorId, creatorId), code ? eq(s.orderCode, toSubscriptionCode(code)) : eq(schema.users.phone, phone!), sql`(${openRequest()} or ${activeNow()})`))
    .orderBy(desc(s.createdAt))
    .limit(10);
}

/**
 * Confirms payment and opens one month. A single statement that only works on this creator's still-pending
 * request. Renewing early adds the month after the one already paid for, so no days are lost.
 */
export async function grantSubscription(creatorId: string, actorId: string, id: string): Promise<boolean> {
  const from = sql`greatest(now(), coalesce((select max(p.ends_at) from subscriptions p where p.user_id = subscriptions.user_id and p.creator_id = subscriptions.creator_id and p.status = 'paid'), now()))`;
  const rows = await db
    .update(s)
    .set({ status: "paid", confirmedBy: actorId, confirmedAt: new Date(), startsAt: from, endsAt: sql`${from} + interval '1 month'` })
    .where(and(eq(s.id, id), eq(s.creatorId, creatorId), eq(s.status, "pending")))
    .returning({ id: s.id });
  return !!rows[0];
}

export async function rejectSubscription(creatorId: string, id: string): Promise<boolean> {
  const rows = await db.update(s).set({ status: "failed" }).where(and(eq(s.id, id), eq(s.creatorId, creatorId), eq(s.status, "pending"))).returning({ id: s.id });
  return !!rows[0];
}

export async function revokeSubscription(creatorId: string, id: string, reason: string): Promise<boolean> {
  const rows = await db.update(s).set({ status: "refunded", revokeReason: reason }).where(and(eq(s.id, id), eq(s.creatorId, creatorId), eq(s.status, "paid"))).returning({ id: s.id });
  return !!rows[0];
}

/** Members per creator, for the community directory. */
export async function countMembers(creatorIds: string[]): Promise<Map<string, number>> {
  if (creatorIds.length === 0) return new Map();
  const rows = await db
    .select({ id: s.creatorId, n: sql<number>`count(distinct ${s.userId})`.mapWith(Number) })
    .from(s)
    .where(and(inArray(s.creatorId, creatorIds), activeNow()))
    .groupBy(s.creatorId);
  return new Map(rows.map((r) => [r.id, r.n]));
}
