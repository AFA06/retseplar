// Copies the voice recogniser's worker and WebAssembly files from node_modules to public/vosk, where the
// browser loads them from our own origin (the content security policy allows nothing else). Runs after npm install.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const from = join("node_modules", "@lichess-org", "vosk-browser", "dist");
const to = join("public", "vosk");
if (!existsSync(from)) {
  console.warn("copy-vosk-assets: @lichess-org/vosk-browser is not installed; voice control will not load.");
  process.exit(0);
}
mkdirSync(to, { recursive: true });
for (const file of ["vosk.worker.js", "vosk.wasm"]) copyFileSync(join(from, file), join(to, file));
