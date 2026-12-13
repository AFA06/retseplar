/**
 * Voice control for cooking mode: the only words the recogniser is allowed to hear, and how a heard phrase
 * becomes an action. No server code here; it runs in the browser and in the unit tests.
 *
 * The recogniser is given exactly these phrases plus "[unk]" as its grammar, so anything else a person says
 * comes out as "[unk]" (or nothing) and is dropped. It cannot transcribe free speech.
 */

export const VOICE_COMMANDS = ["next", "prev", "video", "videoStop", "scrollDown", "scrollUp", "timerStart", "timerStop"] as const;
export type VoiceCommand = (typeof VOICE_COMMANDS)[number];

/** Languages with a voice model. Other interface languages show no microphone button. */
export const VOICE_LANGS = ["uz", "ru"] as const;
export type VoiceLang = (typeof VOICE_LANGS)[number];

export function voiceLangFor(locale: string): VoiceLang | null {
  return (VOICE_LANGS as readonly string[]).includes(locale) ? (locale as VoiceLang) : null;
}

/**
 * What can be said for each action. Several spellings are listed where the model's dictionary might use either;
 * a word the model does not know is ignored by it, so an extra spelling costs nothing. `npm run voice:models`
 * reports which of these each model knows.
 */
export const VOICE_PHRASES: Record<VoiceLang, Record<VoiceCommand, string[]>> = {
  uz: {
    next: ["oldinga", "keyingisi", "keyingi"],
    prev: ["orqaga", "oldingisi", "oldingi"],
    video: ["video", "video start", "video boshla", "videoni boshla", "videoni qo'y", "videoni ko'rsat"],
    videoStop: ["video stop", "video to'xtat", "videoni to'xtat", "videoni o'chir", "pauza"],
    scrollDown: ["pastga", "pasga"],
    scrollUp: ["tepaga", "yuqoriga"],
    timerStart: ["taymer start", "taymer boshla", "timer start"],
    timerStop: ["taymer stop", "taymer to'xtat", "timer stop"],
  },
  ru: {
    next: ["дальше", "вперёд", "вперед", "следующий"],
    prev: ["назад", "предыдущий"],
    video: ["видео", "видео старт", "включи видео", "запусти видео", "поставь видео"],
    videoStop: ["видео стоп", "стоп видео", "останови видео", "выключи видео", "пауза"],
    scrollDown: ["вниз"],
    scrollUp: ["вверх"],
    timerStart: ["таймер старт", "запусти таймер"],
    timerStop: ["таймер стоп", "останови таймер"],
  },
};

/** Model archives are cached in the browser by URL: raise this when a model file is replaced so browsers fetch the new one. */
export const VOICE_MODEL_VERSION = 1;

export const voiceModelUrl = (lang: VoiceLang) => `/api/voice-model/${lang}?v=${VOICE_MODEL_VERSION}`;

/** Where each model archive is kept in file storage (see scripts/voice-models.ts). */
export const VOICE_MODEL_KEYS: Record<VoiceLang, string> = {
  uz: "voice-models/vosk-model-small-uz-0.22.tar.gz",
  ru: "voice-models/vosk-model-small-ru-0.22.tar.gz",
};

/** Lower case, one kind of apostrophe, single spaces. */
export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/[^\p{L}\p{N}'\[\] ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word the recogniser may output for a language, as a Vosk grammar (JSON list of phrases). */
export function voiceGrammar(lang: VoiceLang): string {
  const phrases = new Set<string>();
  for (const list of Object.values(VOICE_PHRASES[lang])) for (const p of list) phrases.add(normalizeSpeech(p));
  return JSON.stringify([...phrases, "[unk]"]);
}

/** The distinct words in a language's phrases, for checking them against a model's dictionary. */
export function voiceWords(lang: VoiceLang): string[] {
  const words = new Set<string>();
  for (const list of Object.values(VOICE_PHRASES[lang])) for (const p of list) for (const w of normalizeSpeech(p).split(" ")) words.add(w);
  return [...words].sort();
}

/**
 * "Stop the video" has to work while the video itself is talking, so it alone is accepted in the middle of other
 * speech, and only in its full two-word form. Heard by mistake it merely pauses.
 */
export function hearsVideoStop(lang: VoiceLang, text: string): boolean {
  const said = ` ${normalizeSpeech(text)} `;
  return VOICE_PHRASES[lang].videoStop.some((phrase) => phrase.includes(" ") && said.includes(` ${normalizeSpeech(phrase)} `));
}

/**
 * The action in a recognised phrase, or null. The whole utterance must be one command, so a command word
 * caught in the middle of other speech ("[unk] oldinga [unk]") does nothing: talking near the phone should
 * not turn pages. Saying the same command twice in a row ("oldinga oldinga") still counts once.
 */
export function matchVoiceCommand(lang: VoiceLang, text: string): VoiceCommand | null {
  const said = normalizeSpeech(text);
  if (!said) return null;
  if (said.includes("[unk]")) return hearsVideoStop(lang, said) ? "videoStop" : null;
  for (const command of VOICE_COMMANDS) {
    for (const phrase of VOICE_PHRASES[lang][command]) {
      const p = normalizeSpeech(phrase);
      if (said === p) return command;
      // The same phrase repeated, e.g. said twice before a pause.
      if (said.split(p).every((part) => part.trim() === "")) return command;
    }
  }
  return null;
}
