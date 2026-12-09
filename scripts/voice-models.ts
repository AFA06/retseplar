import { config } from "dotenv";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { VOICE_LANGS, VOICE_MODEL_KEYS, voiceWords, type VoiceLang } from "../src/lib/voice-commands";

/**
 * Prepares the voice models for cooking mode and puts them in file storage, once per model version.
 *
 *   npm run voice:models -- uz ru            download, check the command words, repack and upload
 *   npm run voice:models -- uz --check-only  download and check, upload nothing
 *
 * For each language it downloads the small Vosk model, reports which command words the model does not know
 * (those words can never be heard and should be respelled in src/lib/voice-commands.ts), repacks the zip as the
 * .tar.gz the browser library reads, and uploads it to the key in VOICE_MODEL_KEYS. Needs `unzip` (or a tar
 * that reads zip files) and `tar`, plus the R2 variables in .env.local. After replacing a model that browsers
 * may already have, raise VOICE_MODEL_VERSION.
 */
config({ path: ".env.local" });

const SOURCES: Record<VoiceLang, string> = {
  uz: "https://alphacephei.com/vosk/models/vosk-model-small-uz-0.22.zip",
  ru: "https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip",
};

const args = process.argv.slice(2);
const checkOnly = args.includes("--check-only");
const langs = args.filter((a): a is VoiceLang => (VOICE_LANGS as readonly string[]).includes(a));
if (langs.length === 0) {
  console.error(`Usage: npm run voice:models -- <${VOICE_LANGS.join("|")}>... [--check-only]`);
  process.exit(1);
}

const work = join(tmpdir(), "retseplar-voice-models");
mkdirSync(work, { recursive: true });

async function download(url: string, file: string) {
  if (existsSync(file)) return console.log(`  using the copy downloaded before: ${file}`);
  console.log(`  downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

function unzip(file: string, into: string) {
  mkdirSync(into, { recursive: true });
  try {
    execFileSync("unzip", ["-q", "-o", file, "-d", into]);
  } catch {
    execFileSync("tar", ["-xf", file, "-C", into]);
  }
}

/** The model's dictionary, from graph/words.txt ("word id" per line), or null when the model has none. */
function dictionary(modelDir: string): Set<string> | null {
  const file = join(modelDir, "graph", "words.txt");
  if (!existsSync(file)) return null;
  return new Set(readFileSync(file, "utf8").split("\n").map((line) => line.split(" ")[0]).filter(Boolean));
}

async function upload(key: string, file: string) {
  // storage.ts is server-only; this script runs with --conditions=react-server (see package.json).
  const { getStorage } = await import("../src/server/storage");
  const storage = getStorage();
  if (!storage) throw new Error("file storage is not configured: set the R2_* variables in .env.local");
  const body = readFileSync(file);
  const url = await storage.createUploadUrl(key, { contentType: "application/gzip", size: body.length }, 15 * 60);
  const response = await fetch(url, { method: "PUT", body, headers: { "Content-Type": "application/gzip" } });
  if (!response.ok) throw new Error(`upload failed: HTTP ${response.status} ${await response.text()}`);
  console.log(`  uploaded to ${key} (${(body.length / 1024 / 1024).toFixed(1)} MB)`);
}

async function main() {
  for (const lang of langs) {
    console.log(`\n[${lang}]`);
    const url = SOURCES[lang];
    const name = url.split("/").pop()!.replace(/\.zip$/, "");
    const zip = join(work, `${name}.zip`);
    await download(url, zip);

    const extracted = join(work, name);
    if (!existsSync(extracted)) unzip(zip, work);
    const modelDir = readdirSync(work).map((n) => join(work, n)).find((p) => p === extracted && statSync(p).isDirectory());
    if (!modelDir) throw new Error(`the archive did not contain the folder ${name}`);

    const words = dictionary(modelDir);
    if (!words) {
      console.warn("  ! graph/words.txt not found: the command words cannot be checked against this model");
    } else {
      const unknown = voiceWords(lang).filter((w) => !words.has(w));
      console.log(`  dictionary: ${words.size} words`);
      if (unknown.length) console.warn(`  ! not in the dictionary, so never heard: ${unknown.join(", ")}`);
      else console.log("  ✓ every command word is in the dictionary");
    }
    if (checkOnly) continue;

    // The browser library expects a .tar.gz with the model in one top folder.
    const archive = join(work, `${name}.tar.gz`);
    execFileSync("tar", ["-czf", archive, "-C", work, name]);
    await upload(VOICE_MODEL_KEYS[lang], archive);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
