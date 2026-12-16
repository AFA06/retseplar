import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLocale, getT } from "@/i18n/server";
import { fileIdFromUrl } from "@/lib/media";
import { toImportedRecipe, youtubeId } from "@/lib/recipe-import";
import { getCurrentUser } from "@/server/auth";
import { getCreatorForUser } from "@/server/creator";
import { discardUpload } from "@/server/media";
import { WINDOW, allow, refund } from "@/server/rate-limit";
import { ImportError, importConfigured, readRecipeFromVideo, type VideoInput } from "@/server/recipe-import";
import { keyedHash } from "@/server/security";
import { getStorage } from "@/server/storage";

/** Watching a long video takes a while. */
export const maxDuration = 300;
const TIME_LIMIT_MS = 280_000;
const LINK_SECONDS = 10 * 60;
/** Every import costs money: limits per creator and for the whole site. */
const PER_CREATOR_DAY = 15;
const PER_SITE_DAY = 200;

/**
 * Reads a recipe from the creator's video and returns it as editor form state. It saves nothing: the creator
 * checks the form and publishes it like any other recipe.
 */
export async function POST(request: Request) {
  const [t, locale, user] = await Promise.all([getT(), getLocale(), getCurrentUser()]);
  const fail = (key: string, status: number) => Response.json({ error: t(key) }, { status });
  if (!user) return fail("err.signInFirst", 401);
  if (user.role !== "admin" && !(await getCreatorForUser(user.id))) return fail("err.needCreator", 403);
  if (!importConfigured()) return fail("imp.err.off", 503);

  const body: unknown = await request.json().catch(() => null);
  const url = typeof body === "object" && body !== null && "url" in body && typeof body.url === "string" ? body.url.trim().slice(0, 500) : "";
  const video = youtubeId(url);
  const fileId = fileIdFromUrl(url);
  const storage = getStorage();

  let input: VideoInput;
  if (video) input = { youtube: `https://www.youtube.com/watch?v=${video}` };
  else if (fileId && storage) {
    // Only a clip this person uploaded themselves.
    const a = schema.mediaAssets;
    const [asset] = await db.select({ key: a.objectKey, type: a.contentType }).from(a).where(and(eq(a.id, fileId), eq(a.ownerId, user.id), eq(a.kind, "video"), eq(a.status, "ready"))).limit(1);
    if (!asset) return fail("err.uploadMissing", 404);
    input = { fileUrl: await storage.createReadUrl(asset.key, LINK_SECONDS), contentType: asset.type };
  } else return fail("imp.err.link", 400);

  // A try is counted up front, so parallel requests cannot slip past the limit, and handed back when it cost
  // nothing: when it was refused here, or when Google turned it away before reading the video.
  const own = keyedHash("user", user.id);
  const refundTry = () => Promise.all([refund("recipe-import", own), refund("recipe-import-all", "all")]).catch(() => undefined);
  const ownOk = await allow("recipe-import", own, PER_CREATOR_DAY, WINDOW.day);
  const siteOk = await allow("recipe-import-all", "all", PER_SITE_DAY, WINDOW.day);
  if (!ownOk || !siteOk) {
    await refundTry();
    return fail("imp.err.limit", 429);
  }

  try {
    const answer = await readRecipeFromVideo(input, locale, AbortSignal.any([request.signal, AbortSignal.timeout(TIME_LIMIT_MS)]));
    const result = toImportedRecipe(answer, url);
    if (!result) return fail("imp.err.noRecipe", 422);
    // The clip was only needed for reading; a full cooking video is not a step clip.
    if (fileId && storage) await discardUpload(storage, user, fileId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("recipe import failed:", error instanceof Error ? error.message : "unknown");
    // Google refused or could not be reached: nothing was read, so the creator keeps the try.
    if (error instanceof ImportError && error.reason === "busy") await refundTry();
    return error instanceof ImportError && error.reason === "unreadable" ? fail("imp.err.unreadable", 422) : fail("imp.err.busy", 502);
  }
}
