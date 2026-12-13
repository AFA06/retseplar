import type { ConversionVideoOptions, InputVideoTrack } from "mediabunny";
import { MEDIA_RULES } from "@/lib/media";

/**
 * Works on videos inside the creator's browser, before anything is uploaded: makes an oversized file small enough,
 * and cuts one long video into a clip per recipe step. It uses the device's own video encoder (WebCodecs), so a
 * large phone video takes seconds to minutes and never passes through our server. The library is only downloaded
 * when a video actually needs work.
 */

/** Why a video could not be worked on. The caller says it in the creator's language. */
export class VideoWorkError extends Error {
  constructor(public reason: "unsupported" | "tooLong" | "failed") {
    super(reason);
  }
}

interface WorkOptions {
  signal: AbortSignal;
  onProgress?: (fraction: number) => void;
}

const LIMIT = MEDIA_RULES.video.maxBytes;
/** Aimed below the limit, because an encoder only roughly keeps to the size it is asked for. */
const TARGET_BYTES = LIMIT * 0.88;
/** Room kept for sound, in bits per second; it is usually copied as it is. */
const AUDIO_BITS = 200_000;
/** Below this, cooking on a phone screen is no longer recognisable. */
const MIN_VIDEO_BITS = 350_000;
const MAX_VIDEO_BITS = 5_000_000;
/** Step clips are short and watched on phones, so they are kept light. */
const CLIP_BITS = 2_500_000;
const CLIP_SIDE = 720;

export const needsCompression = (file: File) => file.size > LIMIT;
/** Without an encoder in the browser there is nothing to work with (old phones and browsers). */
export const canProcessVideo = () => typeof window !== "undefined" && "VideoEncoder" in window && "VideoDecoder" in window;

/** The short side of the picture that still looks clean at this bitrate. */
export const sideForBitrate = (bits: number) => (bits >= 3_000_000 ? 1080 : bits >= 1_200_000 ? 720 : bits >= 600_000 ? 480 : 360);

/** Bits per second the picture may use so the whole video fits the limit, or null when it is simply too long. */
export function bitrateFor(seconds: number, targetBytes = TARGET_BYTES): number | null {
  if (!(seconds > 0)) return null;
  const bits = Math.floor((targetBytes * 8) / seconds - AUDIO_BITS);
  return bits < MIN_VIDEO_BITS ? null : Math.min(bits, MAX_VIDEO_BITS);
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function convert(file: File, spec: { bits: number; side: number; trim?: { start: number; end: number } }, { signal, onProgress }: WorkOptions): Promise<File> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
  signal.throwIfAborted();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = async (track: InputVideoTrack): Promise<ConversionVideoOptions> => {
    const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
    const scale = Math.min(1, spec.side / Math.min(width, height));
    return {
      codec: "avc",
      quality: new Quality({ bitrate: spec.bits }),
      width: even(width * scale),
      height: even(height * scale),
      fit: "fill",
      frameRate: 30,
      keyFrameInterval: 2,
      forceTranscode: true,
      // Some players ignore the rotation note in a file, so phone videos are turned for real.
      allowTransformationMetadata: false,
    };
  };
  const conversion = await Conversion.init({ input, output, tracks: "primary", trim: spec.trim, video, showWarnings: false });
  const gone = conversion.discardedTracks.find((d) => d.track.type === "video");
  if (!conversion.isValid || gone) throw new VideoWorkError("unsupported");
  if (onProgress) conversion.onProgress = onProgress;
  const cancel = () => void conversion.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await conversion.execute();
  } finally {
    signal.removeEventListener("abort", cancel);
    input.dispose();
  }
  signal.throwIfAborted();
  if (!target.buffer) throw new VideoWorkError("failed");
  return new File([target.buffer], `${file.name.replace(/\.[^.]+$/, "") || "video"}.mp4`, { type: "video/mp4" });
}

/** A cancelled job stays a cancellation; everything else the library can throw becomes one of our reasons. */
async function guarded<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  if (!canProcessVideo()) throw new VideoWorkError("unsupported");
  try {
    return await work();
  } catch (problem) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    if (problem instanceof VideoWorkError) throw problem;
    console.error("video processing failed:", problem);
    throw new VideoWorkError("failed");
  }
}

/** Length of a video in seconds, read from the file itself. */
export function videoDuration(file: File, signal: AbortSignal): Promise<number> {
  return guarded(signal, async () => {
    const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      return await input.computeDuration();
    } finally {
      input.dispose();
    }
  });
}

/** Makes a video fit the upload limit. A file that already fits is returned untouched. */
export async function compressVideo(file: File, options: WorkOptions): Promise<File> {
  if (!needsCompression(file)) return file;
  return guarded(options.signal, async () => {
    const seconds = await videoDuration(file, options.signal);
    let bits = bitrateFor(seconds);
    if (bits === null) throw new VideoWorkError("tooLong");
    // Usually one pass. A very detailed picture can come out larger than asked; then the next pass asks for less,
    // by as much as this one overshot, and with a smaller picture.
    let side = sideForBitrate(bits);
    for (let pass = 0; pass < 3; pass++) {
      const smaller = await convert(file, { bits, side }, options);
      if (!needsCompression(smaller)) return smaller;
      bits = Math.max(MIN_VIDEO_BITS, Math.floor(bits * Math.min(0.7, (TARGET_BYTES / smaller.size) * 0.85)));
      side = Math.min(sideForBitrate(bits), side > 720 ? 720 : side > 480 ? 480 : 360);
    }
    throw new VideoWorkError("tooLong");
  });
}

/** One part of a longer video as its own small file. */
export function cutClip(file: File, trim: { start: number; end: number }, options: WorkOptions): Promise<File> {
  return guarded(options.signal, () => convert(file, { bits: CLIP_BITS, side: CLIP_SIDE, trim }, options));
}
