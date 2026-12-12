import { config } from "dotenv";
config({ path: ".env.local" });
import assert from "node:assert/strict";

/**
 * Memberships and private communities against a real database: who gets in, for how long, and what stays
 * closed. Everything it creates is removed again. Use a test database. Run with: npm run test:memberships
 */
async function main() {
  const { db, schema } = await import("../src/db");
  const { eq, inArray } = await import("drizzle-orm");
  const subs = await import("../src/server/subscriptions");
  const access = await import("../src/server/access");
  const community = await import("../src/server/community");
  const ok = (text: string) => console.log("  ✓", text);
  const tag = `t${Date.now()}`;
  const DAY = 86_400_000;

  const [owner, fan, stranger, rival] = await db
    .insert(schema.users)
    .values(["owner", "fan", "stranger", "rival"].map((n) => ({ name: n, email: `${tag}-${n}@example.com`, passwordHash: "x" })))
    .returning({ id: schema.users.id, name: schema.users.name, phone: schema.users.phone, role: schema.users.role });
  try {
    const [creator, other] = await db
      .insert(schema.creators)
      .values([
        { userId: owner.id, slug: tag, name: "Owner", telegramUsername: "owner_test", subscriptionPrice: 29_000 },
        { userId: rival.id, slug: `${tag}-2`, name: "Rival", telegramUsername: "rival_test", subscriptionPrice: 19_000 },
      ])
      .returning();
    const recipe = (creatorId: string, n: number) => ({ creatorId, slug: `${tag}-r${n}`, title: `R${n}`, description: "d", coverUrl: "https://example.com/a.jpg", servings: 2, prepTimeMinutes: 1, cookTimeMinutes: 1, difficulty: "easy" as const, isPremium: true, priceAmount: 10_000, status: "published" as const });
    const [r1, r2, foreign] = await db.insert(schema.recipes).values([recipe(creator.id, 1), recipe(creator.id, 2), recipe(other.id, 3)]).returning({ id: schema.recipes.id });
    await db.insert(schema.purchases).values({ userId: fan.id, recipeId: r1.id, creatorId: creator.id, amount: 10_000, currency: "UZS", status: "paid" });
    const open = () => subs.openSubscription(fan, creator.id, { shareContact: false, priceText: String });

    assert.deepEqual(await subs.openSubscription(owner, creator.id, { shareContact: false, priceText: String }), { ok: false, error: "own" });
    const results = await Promise.all([open(), open(), open()]);
    assert.ok(results.every((r) => r.ok));
    const { pending } = await subs.listMemberOrders(creator.id);
    assert.equal(pending.length, 1);
    assert.match(pending[0].code, /^SB-[A-Z0-9]{6}$/);
    assert.equal(pending[0].amount, 29_000);
    assert.equal(await access.hasPaidAccess(fan.id, r2.id, creator.id), false);
    assert.equal(await community.getMembership(fan, creator), null);
    ok("a request opens once however often it is tapped, and gives nothing until it is confirmed");

    assert.equal((await subs.searchMemberOrders(creator.id, pending[0].code)).length, 1);
    assert.equal((await subs.searchMemberOrders(creator.id, pending[0].code.slice(3).toLowerCase())).length, 1);
    assert.equal((await subs.searchMemberOrders(other.id, pending[0].code)).length, 0);
    assert.equal(await subs.grantSubscription(other.id, rival.id, pending[0].id), false);
    const grants = await Promise.all([1, 2].map(() => subs.grantSubscription(creator.id, owner.id, pending[0].id)));
    assert.deepEqual(grants.sort(), [false, true]);
    ok("only the creator it belongs to can find or confirm it, and only once");

    assert.equal(await access.hasPaidAccess(fan.id, r2.id, creator.id), true);
    assert.equal(await access.hasPaidAccess(fan.id, foreign.id, other.id), false);
    assert.deepEqual(await community.getMembership(fan, creator), { canModerate: false, isOwner: false });
    assert.equal(await community.getMembership(stranger, creator), null);
    assert.equal(await community.getMembership(null, creator), null);
    assert.equal(await community.getMembership(rival, creator), null);
    assert.equal((await community.getMembership(owner, creator))?.canModerate, true);
    ok("a member gets that creator's recipes and community, and nobody else's; strangers and other creators get nothing");

    assert.deepEqual(await open(), { ok: false, error: "early" });
    const soon = new Date(Date.now() + 3 * DAY);
    await db.update(schema.subscriptions).set({ endsAt: soon }).where(eq(schema.subscriptions.id, pending[0].id));
    assert.ok((await open()).ok);
    const renewal = (await subs.listMemberOrders(creator.id)).pending[0];
    await subs.grantSubscription(creator.id, owner.id, renewal.id);
    const after = await subs.getMySubscription(fan.id, creator.id);
    assert.ok(after.endsAt!.getTime() >= soon.getTime() + 28 * DAY && after.endsAt!.getTime() <= soon.getTime() + 32 * DAY);
    const desk = await subs.listMemberOrders(creator.id);
    assert.equal(desk.members, 1);
    assert.equal(desk.income30, 58_000);
    ok("renewing is possible in the last week and adds a month after the paid one");

    const [challenge] = await db.insert(schema.communityPosts).values({ creatorId: creator.id, authorId: owner.id, kind: "challenge", title: "C", endsAt: new Date(Date.now() + DAY), recipeId: r1.id }).returning({ id: schema.communityPosts.id });
    const [entry] = await db.insert(schema.communityPosts).values({ creatorId: creator.id, authorId: fan.id, kind: "result", title: "E", challengeId: challenge.id }).returning({ id: schema.communityPosts.id });
    await db.insert(schema.communityComments).values({ postId: challenge.id, authorId: fan.id, body: "hi" });
    await db.insert(schema.communityLikes).values({ postId: challenge.id, userId: fan.id });
    const post = (await community.getPost(fan.id, creator.id, challenge.id))!;
    assert.deepEqual([post.byCreator, post.likes, post.liked, post.comments, post.entries, post.recipe?.title], [true, 1, true, 1, 1, "R1"]);
    assert.equal((await community.getPost(owner.id, creator.id, challenge.id))!.liked, false);
    assert.equal(await community.getPost(fan.id, other.id, challenge.id), null);
    assert.deepEqual((await community.listEntries(fan.id, challenge.id)).map((e) => [e.id, e.challenge?.id]), [[entry.id, challenge.id]]);
    assert.equal((await community.listPosts(fan.id, { creatorIds: [] })).items.length, 0);
    assert.ok(await community.getOpenChallenge(creator.id, challenge.id));
    await db.update(schema.communityPosts).set({ endsAt: new Date(Date.now() - 1000) }).where(eq(schema.communityPosts.id, challenge.id));
    assert.equal(await community.getOpenChallenge(creator.id, challenge.id), null);
    ok("posts carry their likes, comments, entries and recipe; a challenge closes on time");

    await db.update(schema.subscriptions).set({ endsAt: new Date(Date.now() - 1000) }).where(eq(schema.subscriptions.userId, fan.id));
    assert.equal(await access.hasPaidAccess(fan.id, r2.id, creator.id), false);
    assert.equal(await access.hasPaidAccess(fan.id, r1.id, creator.id), true);
    assert.equal(await community.getMembership(fan, creator), null);
    ok("when a membership ends its recipes and community close, and a bought recipe stays open");

    await db.update(schema.subscriptions).set({ endsAt: new Date(Date.now() + DAY) }).where(eq(schema.subscriptions.id, renewal.id));
    assert.equal(await subs.revokeSubscription(other.id, renewal.id, "no"), false);
    assert.equal(await subs.revokeSubscription(creator.id, renewal.id, "refund"), true);
    assert.equal(await community.getMembership(fan, creator), null);
    ok("only its creator can take a membership back, and access ends at once");
  } finally {
    await db.delete(schema.creators).where(inArray(schema.creators.userId, [owner.id, rival.id]));
    await db.delete(schema.users).where(inArray(schema.users.id, [owner, fan, stranger, rival].map((u) => u.id)));
  }
  console.log("\nAll membership checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
