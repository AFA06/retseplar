"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/server/auth";
import { getCommunityCreator, getMembership, getOpenChallenge, getPostOwnership, listCommunityRecipes } from "@/server/community";
import { WINDOW, allow } from "@/server/rate-limit";
import { keyedHash } from "@/server/security";

export type CommunityResult<T = unknown> = ({ ok: true } & T) | { ok: false; error: string };

const uuid = z.string().uuid();
const MAX_PHOTO_BASE64 = 800_000;

const postSchema = z.object({
  creatorId: uuid,
  kind: z.enum(["discussion", "question", "result", "announcement", "challenge"]),
  title: z.string().trim().min(3, "comm.err.title").max(140, "comm.err.title"),
  body: z.string().trim().max(5000, "comm.err.long"),
  recipeId: uuid.nullable(),
  challengeId: uuid.nullable(),
  /** Challenges only: how many days entries stay open. */
  days: z.number().int().min(1).max(90).nullable(),
  photo: z.string().regex(/^\/9j\/[A-Za-z0-9+/]+=*$/, "review.photoFail").max(MAX_PHOTO_BASE64, "err.photoBig").nullable(),
});
export type PostInput = z.input<typeof postSchema>;

export async function createPost(input: PostInput): Promise<CommunityResult<{ href: string }>> {
  const t = await getT();
  const fail = (key: string) => ({ ok: false as const, error: t(key) });
  const user = await getCurrentUser();
  if (!user) return fail("order.err.signIn");
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) {
    const { message } = parsed.error.issues[0];
    return fail(/^(comm|err|review)\./.test(message) ? message : "comm.err.bad");
  }
  const d = parsed.data;
  const creator = await getCommunityCreator({ id: d.creatorId });
  const membership = creator ? await getMembership(user, creator) : null;
  if (!creator || !membership) return fail("comm.err.members");
  // Announcements and challenges are the creator's voice.
  if ((d.kind === "announcement" || d.kind === "challenge") && !membership.canModerate) return fail("comm.err.members");
  if (!(await allow("community-post", keyedHash("user", user.id), 15, WINDOW.hour))) return fail("auth.a.tooMany");
  if (d.challengeId && (d.kind !== "result" || !(await getOpenChallenge(creator.id, d.challengeId)))) return fail("comm.err.closed");
  if (d.recipeId && !(await listCommunityRecipes(creator.id)).some((r) => r.id === d.recipeId)) return fail("comm.err.bad");

  const id = crypto.randomUUID();
  const insertPost = db.insert(schema.communityPosts).values({
    id,
    creatorId: creator.id,
    authorId: user.id,
    kind: d.kind,
    title: d.title,
    body: d.body,
    recipeId: d.recipeId,
    challengeId: d.challengeId,
    endsAt: d.kind === "challenge" && d.days ? new Date(Date.now() + d.days * WINDOW.day) : null,
  });
  // Both or neither: a post never appears without the photo it was sent with.
  if (d.photo) await db.batch([insertPost, db.insert(schema.communityPhotos).values({ postId: id, data: d.photo })]);
  else await insertPost;

  revalidatePath(`/community/${creator.slug}`, "layout");
  return { ok: true, href: `/community/${creator.slug}/${d.challengeId ?? id}` };
}

/** The signed-in person, the post and what they may do with it; null for anyone outside the community. */
async function openPost(postId: string) {
  const user = await getCurrentUser();
  if (!user || !uuid.safeParse(postId).success) return null;
  const post = await getPostOwnership(postId);
  const membership = post ? await getMembership(user, post.creator) : null;
  return post && membership ? { user, post, membership } : null;
}

export async function addComment(postId: string, body: string, parentId: string | null = null): Promise<CommunityResult> {
  const t = await getT();
  const ctx = await openPost(postId);
  if (!ctx) return { ok: false, error: t("comm.err.members") };
  const text = String(body ?? "").trim();
  if (!text || text.length > 2000) return { ok: false, error: t("comm.err.comment") };
  if (!(await allow("community-comment", keyedHash("user", ctx.user.id), 60, WINDOW.hour))) return { ok: false, error: t("auth.a.tooMany") };
  if (parentId !== null) {
    // An answer belongs under a comment of the same post, never under one from somewhere else.
    if (!uuid.safeParse(parentId).success) return { ok: false, error: t("comm.err.bad") };
    const c = schema.communityComments;
    const [parent] = await db.select({ id: c.id }).from(c).where(and(eq(c.id, parentId), eq(c.postId, postId))).limit(1);
    if (!parent) return { ok: false, error: t("comm.err.bad") };
  }
  await db.insert(schema.communityComments).values({ postId, authorId: ctx.user.id, body: text, parentId });
  revalidatePath(`/community/${ctx.post.creator.slug}`, "layout");
  return { ok: true };
}

export async function setLiked(postId: string, liked: boolean): Promise<void> {
  const ctx = await openPost(postId);
  if (!ctx) return;
  const likes = schema.communityLikes;
  if (liked) await db.insert(likes).values({ postId, userId: ctx.user.id }).onConflictDoNothing();
  else await db.delete(likes).where(and(eq(likes.postId, postId), eq(likes.userId, ctx.user.id)));
}

/** Its author, the creator or an admin. Comments, the photo and, for a challenge, its entries go with it. */
export async function deletePost(postId: string): Promise<CommunityResult> {
  const ctx = await openPost(postId);
  if (!ctx || !(ctx.membership.canModerate || ctx.post.authorId === ctx.user.id)) return { ok: false, error: (await getT())("comm.err.members") };
  await db.delete(schema.communityPosts).where(eq(schema.communityPosts.id, postId));
  revalidatePath(`/community/${ctx.post.creator.slug}`, "layout");
  return { ok: true };
}

export async function deleteComment(commentId: string): Promise<CommunityResult> {
  const denied = async () => ({ ok: false as const, error: (await getT())("comm.err.members") });
  if (!uuid.safeParse(commentId).success) return denied();
  const c = schema.communityComments;
  const [comment] = await db.select({ postId: c.postId, authorId: c.authorId }).from(c).where(eq(c.id, commentId)).limit(1);
  const ctx = comment ? await openPost(comment.postId) : null;
  if (!comment || !ctx || !(ctx.membership.canModerate || comment.authorId === ctx.user.id)) return denied();
  await db.delete(c).where(eq(c.id, commentId));
  revalidatePath(`/community/${ctx.post.creator.slug}`, "layout");
  return { ok: true };
}

/** The creator marks (or unmarks) an entry as a winner. There may be several, or none. */
export async function setWinner(postId: string, winner: boolean): Promise<CommunityResult> {
  const ctx = await openPost(postId);
  if (!ctx || !ctx.membership.canModerate || !ctx.post.challengeId) return { ok: false, error: (await getT())("comm.err.members") };
  await db.update(schema.communityPosts).set({ isWinner: winner }).where(eq(schema.communityPosts.id, postId));
  revalidatePath(`/community/${ctx.post.creator.slug}`, "layout");
  return { ok: true };
}
