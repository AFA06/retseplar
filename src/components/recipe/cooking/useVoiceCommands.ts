"use client";

import * as React from "react";
import { matchVoiceCommand, voiceGrammar, voiceModelUrl, type VoiceCommand, type VoiceLang } from "@/lib/voice-commands";

/**
 * Hands-free control for cooking mode, recognised entirely in the browser by Vosk (WebAssembly, in a worker).
 *
 * - Off until the cook turns it on, and only while the cooking screen is open: leaving the page, switching tab
 *   or turning it off closes the microphone.
 * - Nothing is recorded. Sound goes from the microphone to the recogniser in small chunks and is dropped once
 *   it has been listened to; nothing is stored, and nothing is sent to our server or anyone else's.
 * - The recogniser only knows the cooking commands (see lib/voice-commands), so it cannot write down
 *   anything else that is said.
 * - The model (~50 MB) is downloaded the first time and then kept by the browser (IndexedDB).
 */

export type VoiceStatus = "off" | "loading" | "listening" | "paused" | "denied" | "unsupported" | "error";

/** Below this the recogniser was guessing; better to do nothing than to turn the page by mistake. */
const MIN_CONFIDENCE = 0.6;
/** One command per this long, so an echo or a repeated word does not act twice. */
const COOLDOWN_MS = 900;
/** The model must have loaded by then, or we give up and say so (a 50 MB download on a slow link takes a while). */
const LOAD_TIMEOUT_MS = 4 * 60_000;

/** How long the last command stays on screen. */
const HEARD_SHOWN_MS = 2500;

const WORKER_URL = "/vosk/vosk.worker.js";
const WASM_URL = "/vosk/vosk.wasm";

type VoskModule = typeof import("@lichess-org/vosk-browser");
type VoskClient = Awaited<ReturnType<VoskModule["createVoskClient"]>>;
type Recognizer = InstanceType<VoskClient["KaldiRecognizer"]>;

interface Running {
  client: VoskClient;
  recognizer: Recognizer;
  stream: MediaStream;
  context: AudioContext;
  processor: ScriptProcessorNode;
  source: MediaStreamAudioSourceNode;
}

export function voiceSupported(): boolean {
  return typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && "indexedDB" in window;
}

export function useVoiceCommands(lang: VoiceLang | null, onCommand: (command: VoiceCommand) => void) {
  const [status, setStatus] = React.useState<VoiceStatus>("off");
  const [heard, setHeard] = React.useState<{ command: VoiceCommand; at: number } | null>(null);
  const running = React.useRef<Running | null>(null);
  /** Bumped on every start and stop, so a slow start that finishes after a stop cleans up after itself. */
  const generation = React.useRef(0);
  const lastAt = React.useRef(0);
  const handler = React.useRef(onCommand);
  /* — the last command shows for a moment, then the hint comes back — */
  React.useEffect(() => {
    if (!heard) return;
    const id = setTimeout(() => setHeard(null), HEARD_SHOWN_MS);
    return () => clearTimeout(id);
  }, [heard]);
  React.useEffect(() => {
    handler.current = onCommand;
  }, [onCommand]);

  const teardown = React.useCallback(() => {
    const r = running.current;
    running.current = null;
    if (!r) return;
    r.processor.onaudioprocess = null;
    r.source.disconnect();
    r.processor.disconnect();
    r.stream.getTracks().forEach((track) => track.stop());
    void r.context.close().catch(() => undefined);
    r.recognizer.remove();
    r.client.terminate();
  }, []);

  const stop = React.useCallback(() => {
    generation.current++;
    teardown();
    setStatus("off");
  }, [teardown]);

  const start = React.useCallback(async () => {
    if (!lang) return;
    if (!voiceSupported()) return setStatus("unsupported");
    const mine = ++generation.current;
    const stale = () => mine !== generation.current;
    setStatus("loading");

    let stream: MediaStream | null = null;
    let client: VoskClient | null = null;
    try {
      // Ask for the microphone first: if the cook says no, nothing is downloaded.
      stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (stale()) return void stream.getTracks().forEach((track) => track.stop());

      const { VoskClient } = await import("@lichess-org/vosk-browser");
      const loading = new VoskClient({ modelUrl: voiceModelUrl(lang), workerUrl: WORKER_URL, wasmUrl: WASM_URL, logLevel: -1 });
      client = loading;
      // The library's createVoskClient() never settles when the model fails to download, so wait for either event.
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), LOAD_TIMEOUT_MS);
        loading.on("load", (message) => {
          clearTimeout(timer);
          if (message.event === "load" && message.result) resolve();
          else reject(new Error("load failed"));
        });
        loading.on("error", (message) => {
          clearTimeout(timer);
          reject(new Error(message.event === "error" ? message.error : "load failed"));
        });
      });
      if (stale()) {
        stream.getTracks().forEach((track) => track.stop());
        return void client.terminate();
      }

      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const context = new Ctor();
      const recognizer = new client.KaldiRecognizer(context.sampleRate, voiceGrammar(lang));
      recognizer.setWords(true);
      recognizer.on("result", (message) => {
        if (message.event !== "result") return;
        const words = message.result.result ?? [];
        if (words.length === 0 || words.some((w) => w.conf < MIN_CONFIDENCE)) return;
        const command = matchVoiceCommand(lang, message.result.text);
        const now = Date.now();
        if (!command || now - lastAt.current < COOLDOWN_MS) return;
        lastAt.current = now;
        setHeard({ command, at: now });
        handler.current(command);
      });

      const source = context.createMediaStreamSource(stream);
      // ScriptProcessor is old but works in every browser, including Safari, without an extra module file.
      const processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (event) => {
        try {
          recognizer.acceptWaveform(event.inputBuffer);
        } catch {
          // A chunk lost while stopping; nothing to do.
        }
      };
      source.connect(processor);
      // Some browsers only run the processor when it is connected to an output; it writes silence.
      processor.connect(context.destination);
      await context.resume().catch(() => undefined);

      running.current = { client, recognizer, stream, context, processor, source };
      setStatus(document.visibilityState === "visible" ? "listening" : "paused");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      client?.terminate();
      if (stale()) return;
      const name = error instanceof DOMException ? error.name : "";
      setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : name === "NotFoundError" ? "unsupported" : "error");
    }
  }, [lang]);

  const toggle = React.useCallback(() => {
    if (status === "loading" || status === "listening" || status === "paused") stop();
    else void start();
  }, [status, start, stop]);

  /* — not listening while the tab is hidden; carries on when the cook comes back — */
  React.useEffect(() => {
    const onVisibility = () => {
      const r = running.current;
      if (!r) return;
      if (document.visibilityState === "visible") {
        r.stream.getTracks().forEach((track) => (track.enabled = true));
        void r.context.resume().catch(() => undefined);
        setStatus("listening");
      } else {
        r.stream.getTracks().forEach((track) => (track.enabled = false));
        void r.context.suspend().catch(() => undefined);
        setStatus("paused");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  /* — leaving cooking mode always closes the microphone — */
  React.useEffect(
    () => () => {
      generation.current++;
      teardown();
    },
    [teardown],
  );

  return { status, heard, start, stop, toggle, available: !!lang };
}
