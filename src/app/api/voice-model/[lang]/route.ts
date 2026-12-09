import { getStorage } from "@/server/storage";
import { VOICE_MODEL_KEYS, voiceLangFor } from "@/lib/voice-commands";

type Context = { params: Promise<{ lang: string }> };

/** Long enough to start a 50 MB download on a slow link; the download itself may run past it. */
const LINK_SECONDS = 10 * 60;

/**
 * Sends the browser to the voice model for cooking mode. The bucket stays private: the model is reached
 * through a short-lived link, like every other stored file. The browser keeps the model after the first
 * download (see useVoiceCommands), so this runs about once per device and language.
 * Needs the bucket's CORS rules to allow GET from the site, because the model is fetched by a worker.
 */
export async function GET(_: Request, { params }: Context) {
  const lang = voiceLangFor((await params).lang);
  const storage = getStorage();
  if (!lang || !storage) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const url = await storage.createReadUrl(VOICE_MODEL_KEYS[lang], LINK_SECONDS);
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
