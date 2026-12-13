import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { hasActiveSubscription } from "@/server/subscriptions";

/**
 * Each creator's private community. Everything that reads or writes goes through `getMembership` first:
 * only running members, the creator and admins get past it, and a lapsed membership closes it at once.
 */

export type PostKind = (typeof schema.communityPostKindEnum.enumValues)[number];
export type Membership = { canModerate: boolean; isOwner: boolean } | null;

export const POSTS_PER_PAGE = 20;
const COMMENTS_SHOWN = 300;

type Viewer = { id: string; role: string } | null;

/** What this person may do in the creator's community, or null when they may not enter. */
export async function getMembership(user: Viewer, creator: { id: string; userId: string | null }): Promise<Membership> {
  if (!user) return null;
  const isOwner = creator.userId === user.id;
  if (isOwner || user.role === "admin") return { canModerate: true, isOwner };
  return (await hasActiveSubscription(user.id, creator.id)) ? { canModerate: false, isOwner: false } : null;
}

export async function getCommunityCreator(by: { slug: string } | { id: string }) {
  const c = schema.creators;
  const [row] = await db
    .select({ id: c.id, userId: c.userId, slug: c.slug, name: c.name, bio: c.bio, avatarUrl: c.avatarUrl, price: c.subscriptionPrice, telegram: c.telegramUsername })
    .from(c)
    .where("slug" in by ? eq(c.slug, by.slug) : eq(c.id, by.id))
    .limit(1);
  return row ?? null;
}

const posts = schema.communityPosts;
const challenge = alias(posts, "challenge");

export interface CommunityPost {
  id: string;
  kind: PostKind;
  title: string;
  body: string;
  createdAt: Date;
  endsAt: Date | null;
  isWinner: boolean;
  authorId: string;
  authorName: string;
  byCreator: boolean;
  creatorId: string;
  creatorSlug: string;
  creatorName: string;
  creatorAvatarUrl: string | null;
  photoId: string | null;
  recipe: { slug: string; title: string } | null;
  challenge: { id: string; title: string } | null;
  likes: number;
  liked: boolean;
  comments: number;
  entries: number;
}

function postQuery(viewerId: string) {
  return db
    .select({
      id: posts.id,
      kind: posts.kind,
      title: posts.title,
      body: posts.body,
      createdAt: posts.createdAt,
      endsAt: posts.endsAt,
      isWinner: posts.isWinner,
      authorId: posts.authorId,
      authorName: schema.users.name,
      byCreator: sql<boolean>`coalesce(${schema.creators.userId} = ${posts.authorId}, false)`,
      creatorId: posts.creatorId,
      creatorSlug: schema.creators.slug,
      creatorName: schema.creators.name,
      creatorAvatarUrl: schema.creators.avatarUrl,
      photoId: schema.communityPhotos.id,
      recipeSlug: schema.recipes.slug,
      recipeTitle: schema.recipes.title,
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      likes: sql<number>`(select count(*) from community_likes l where l.post_id = ${posts.id})`.mapWith(Number),
      liked: sql<boolean>`exists (select 1 from community_likes l where l.post_id = ${posts.id} and l.user_id = ${viewerId})`,
      comments: sql<number>`(select count(*) from community_comments c where c.post_id = ${posts.id})`.mapWith(Number),
      entries: sql<number>`(select count(*) from community_posts e where e.challenge_id = ${posts.id})`.mapWith(Number),
    })
    .from(posts)
    .innerJoin(schema.users, eq(schema.users.id, posts.authorId))
    .innerJoin(schema.creators, eq(schema.creators.id, posts.creatorId))
    .leftJoin(schema.communityPhotos, eq(schema.communityPhotos.postId, posts.id))
    .leftJoin(schema.recipes, and(eq(schema.recipes.id, posts.recipeId), eq(schema.recipes.status, "published")))
    .leftJoin(challenge, eq(challenge.id, posts.challengeId));
}

type PostRow = Awaited<ReturnType<typeof postQuery>>[number];
const toPost = ({ recipeSlug, recipeTitle, challengeId, challengeTitle, ...p }: PostRow): CommunityPost => ({
  ...p,
  recipe: recipeSlug && recipeTitle ? { slug: recipeSlug, title: recipeTitle } : null,
  challenge: challengeId && challengeTitle ? { id: challengeId, title: challengeTitle } : null,
});

export type PostSort = "new" | "top";

/** Newest first, or the most liked first. Callers pass only creators whose community the viewer may enter. */
export async function listPosts(viewerId: string, f: { creatorIds: string[]; kind?: PostKind; sort?: PostSort; page?: number }): Promise<{ items: CommunityPost[]; hasMore: boolean }> {
  if (f.creatorIds.length === 0) return { items: [], hasMore: false };
  const rows = await postQuery(viewerId)
    .where(and(inArray(posts.creatorId, f.creatorIds), f.kind ? eq(posts.kind, f.kind) : undefined))
    .orderBy(...(f.sort === "top" ? [sql`(select count(*) from community_likes l where l.post_id = ${posts.id}) desc`] : []), desc(posts.createdAt), desc(posts.id))
    .limit(POSTS_PER_PAGE + 1)
    .offset(((f.page ?? 1) - 1) * POSTS_PER_PAGE);
  return { items: rows.slice(0, POSTS_PER_PAGE).map(toPost), hasMore: rows.length > POSTS_PER_PAGE };
}

/** Entries to a challenge: winners first, then the most liked. */
export async function listEntries(viewerId: string, challengeId: string): Promise<CommunityPost[]> {
  const rows = await postQuery(viewerId).where(eq(posts.challengeId, challengeId)).orderBy(desc(posts.isWinner), desc(posts.createdAt)).limit(200);
  return rows.map(toPost).sort((a, b) => Number(b.isWinner) - Number(a.isWinner) || b.likes - a.likes);
}

export async function getPost(viewerId: string, creatorId: string, id: string): Promise<CommunityPost | null> {
  const [row] = await postQuery(viewerId).where(and(eq(posts.id, id), eq(posts.creatorId, creatorId))).limit(1);
  return row ? toPost(row) : null;
}

export interface CommunityComment {
  id: string;
  body: string;
  createdAt: Date;
  authorId: string;
  authorName: string;
  replies: CommunityComment[];
}

/** The conversation under a post: oldest first, each answer under the comment it answers. */
export async function listComments(postId: string): Promise<CommunityComment[]> {
  const rows = await db
    .select({ id: schema.communityComments.id, parentId: schema.communityComments.parentId, body: schema.communityComments.body, createdAt: schema.communityComments.createdAt, authorId: schema.communityComments.authorId, authorName: schema.users.name })
    .from(schema.communityComments)
    .innerJoin(schema.users, eq(schema.users.id, schema.communityComments.authorId))
    .where(eq(schema.communityComments.postId, postId))
    .orderBy(asc(schema.communityComments.createdAt))
    .limit(COMMENTS_SHOWN);
  const byId = new Map(rows.map((c): [string, CommunityComment] => [c.id, { id: c.id, body: c.body, createdAt: c.createdAt, authorId: c.authorId, authorName: c.authorName, replies: [] }]));
  const top: CommunityComment[] = [];
  for (const row of rows) (byId.get(row.parentId ?? "")?.replies ?? top).push(byId.get(row.id)!);
  return top;
}

/** The creator's published recipes, for tying a post to one. */
export async function listCommunityRecipes(creatorId: string): Promise<{ id: string; slug: string; title: string; coverUrl: string }[]> {
  return db
    .select({ id: schema.recipes.id, slug: schema.recipes.slug, title: schema.recipes.title, coverUrl: schema.recipes.coverUrl })
    .from(schema.recipes)
    .where(and(eq(schema.recipes.creatorId, creatorId), eq(schema.recipes.status, "published")))
    .orderBy(desc(schema.recipes.publishedAt));
}

/** What an outsider may know about a community: how big it is, never what is said in it. */
export async function countPosts(creatorIds: string[]): Promise<Map<string, number>> {
  if (creatorIds.length === 0) return new Map();
  const rows = await db.select({ id: posts.creatorId, n: count() }).from(posts).where(inArray(posts.creatorId, creatorIds)).groupBy(posts.creatorId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** The post with the creator it belongs to: what an action needs to decide who may touch it. */
export async function getPostOwnership(postId: string) {
  const [row] = await db
    .select({ id: posts.id, kind: posts.kind, authorId: posts.authorId, challengeId: posts.challengeId, endsAt: posts.endsAt, creator: { id: schema.creators.id, userId: schema.creators.userId, slug: schema.creators.slug } })
    .from(posts)
    .innerJoin(schema.creators, eq(schema.creators.id, posts.creatorId))
    .where(eq(posts.id, postId))
    .limit(1);
  return row ?? null;
}

/** An open challenge of this creator, or null when it does not exist or entries have closed. */
export async function getOpenChallenge(creatorId: string, id: string) {
  const [row] = await db.select({ id: posts.id, endsAt: posts.endsAt }).from(posts).where(and(eq(posts.id, id), eq(posts.creatorId, creatorId), eq(posts.kind, "challenge"), isNull(posts.challengeId))).limit(1);
  return row && (!row.endsAt || row.endsAt.getTime() > Date.now()) ? row : null;
}
