import { FILE_URL } from "@/lib/media";

/**
 * A video is either a clip uploaded to us or a link: YouTube, Vimeo, or a direct .mp4/.webm file over https.
 * Only these hosts are ever embedded, so a creator cannot put an arbitrary page in an iframe.
 */
export type VideoSource = { kind: "youtube" | "vimeo"; embedUrl: string } | { kind: "file"; src: string };

const YOUTUBE_ID = /^[\w-]{11}$/;

/** Clips uploaded before file storage existed are still served from here, in pieces of this size. New ones are files, see lib/media. */
export const UPLOADED_VIDEO = /^\/api\/video\/[0-9a-f-]{36}$/i;
export const VIDEO_PART_BYTES = 1024 * 1024;

/** "83", "83s", "1m23s" or "1h2m3s", the ways YouTube writes a moment in a link; null for anything else. */
function linkSeconds(value: string | null): number | null {
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s?)?$/.exec(value ?? "");
  if (!value || !m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** The part of the video a YouTube link points at: "?t=83&end=120" plays only that part. `end` is our own addition. */
function partOf(url: URL): { start: number; end: number | null } {
  const start = linkSeconds(url.searchParams.get("t") ?? url.searchParams.get("start")) ?? 0;
  const end = linkSeconds(url.searchParams.get("end"));
  return { start, end: end !== null && end > start ? end : null };
}

const embedPart = (url: URL) => {
  const { start, end } = partOf(url);
  const query = [start > 0 ? `start=${start}` : "", end ? `end=${end}` : ""].filter(Boolean).join("&");
  return query ? `?${query}` : "";
};

/** A YouTube link to one part of a video. */
export const youtubePartUrl = (id: string, start: number, end: number | null) => `https://youtu.be/${id}?t=${start}${end !== null && end > start ? `&end=${end}` : ""}`;

/** The video and the part of it a saved YouTube link points at, or null for any other link. */
export function readYoutubePart(input: string): { id: string; start: number; end: number | null } | null {
  const video = parseVideoUrl(input);
  const id = video?.kind === "youtube" ? /\/embed\/([\w-]{11})/.exec(video.embedUrl)?.[1] : undefined;
  return id ? { id, ...partOf(new URL(input.trim())) } : null;
}

/** "1:23" or "1:02:03" or plain seconds, as people type a moment; null when it is not one. */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length > 3 || !parts.every((p) => /^\d{1,5}$/.test(p)) || parts.slice(1).some((p) => Number(p) > 59)) return null;
  return parts.reduce((total, p) => total * 60 + Number(p), 0);
}

export function parseVideoUrl(input: string): VideoSource | null {
  if (FILE_URL.test(input.trim()) || UPLOADED_VIDEO.test(input.trim())) return { kind: "file", src: input.trim() };
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");

  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    return YOUTUBE_ID.test(id) ? { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}${embedPart(url)}` } : null;
  }
  if (host === "youtube.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const id = url.searchParams.get("v") ?? (["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : null);
    return id && YOUTUBE_ID.test(id) ? { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}${embedPart(url)}` } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean).find((part) => /^\d+$/.test(part));
    return id ? { kind: "vimeo", embedUrl: `https://player.vimeo.com/video/${id}` } : null;
  }
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return { kind: "file", src: url.toString() };
  return null;
}
