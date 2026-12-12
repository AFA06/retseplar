import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/server/auth";
import { getMembership } from "@/server/community";

/** A photo from a private community. Membership is checked on every request; a stranger gets the same 404 as a missing photo. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const user = await getCurrentUser();
  if (!user || !z.string().uuid().safeParse(id).success) return notFound();

  const [owner] = await db
    .select({ id: schema.creators.id, userId: schema.creators.userId })
    .from(schema.communityPhotos)
    .innerJoin(schema.communityPosts, eq(schema.communityPosts.id, schema.communityPhotos.postId))
    .innerJoin(schema.creators, eq(schema.creators.id, schema.communityPosts.creatorId))
    .where(eq(schema.communityPhotos.id, id))
    .limit(1);
  if (!owner || !(await getMembership(user, owner))) return notFound();
  const [photo] = await db.select({ data: schema.communityPhotos.data }).from(schema.communityPhotos).where(eq(schema.communityPhotos.id, id)).limit(1);
  if (!photo) return notFound();
  return new Response(new Uint8Array(Buffer.from(photo.data, "base64")), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
}
