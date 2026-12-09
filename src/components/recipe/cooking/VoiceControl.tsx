"use client";

import * as React from "react";
import { Loader2, Mic, MicOff } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { VoiceCommand } from "@/lib/voice-commands";
import type { VoiceStatus } from "@/components/recipe/cooking/useVoiceCommands";

/**
 * The small voice control switch in the cooking top bar. `on` is the cook's choice; the dot inside the knob
 * shows what the microphone is actually doing (loading, listening, or a problem).
 */
export function VoiceSwitch({ on, status, onChange }: { on: boolean; status: VoiceStatus; onChange: (on: boolean) => void }) {
  const t = useT();
  const problem = status === "denied" || status === "unsupported" || status === "error";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      aria-label={t("cook.voice.switch")}
      title={on ? t("cook.voice.turnOff") : t("cook.voice.turnOn")}
      className="flex h-12 shrink-0 items-center gap-1.5 rounded-full px-2 text-amber-900 transition-colors hover:bg-amber-100"
    >
      {/* On a phone the top bar is tight, so the switch shows without the icon. */}
      {on ? <Mic className="hidden h-4 w-4 sm:block" aria-hidden="true" /> : <MicOff className="hidden h-4 w-4 text-amber-500 sm:block" aria-hidden="true" />}
      <span className={cn("relative h-5 w-9 rounded-full transition-colors", on ? (problem ? "bg-clay-400" : "bg-amber-700") : "bg-amber-200")} aria-hidden="true">
        <span
          className={cn(
            "absolute top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-50 shadow transition-[left]",
            on ? "left-[1.125rem]" : "left-0.5",
          )}
        >
          {on && status === "loading" && <Loader2 className="h-3 w-3 animate-spin text-amber-700" />}
          {on && status === "listening" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sage-500" />}
        </span>
      </span>
    </button>
  );
}

/** How long the list of commands shows after listening starts, before the line shrinks to "Listening". */
const HINT_MS = 6000;

/** What voice control is doing, and the last command it acted on. Read out by screen readers too. */
export function VoiceStatusBar({ status, heard }: { status: VoiceStatus; heard: { command: VoiceCommand; at: number } | null }) {
  const t = useT();
  const [hint, setHint] = React.useState(true);
  const listening = status === "listening";
  React.useEffect(() => {
    if (!listening) return;
    const id = setTimeout(() => setHint(false), HINT_MS);
    return () => {
      clearTimeout(id);
      setHint(true);
    };
  }, [listening]);
  if (status === "off") return null;
  const problem = status === "denied" || status === "unsupported" || status === "error";
  // Once the hint has gone, "listening" is shown by the dot in the switch; phones and short screens keep the line
  // for screen readers only, so a command it confirms is still announced.
  const quiet = listening && !hint && !heard;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "mx-auto mt-2 max-w-6xl rounded-2xl px-3 text-center text-xs sm:px-4 sm:text-sm short:mt-1",
        quiet ? "py-1 max-sm:sr-only short:sr-only" : "py-1.5 sm:py-2 sm:text-base short:py-1",
        problem ? "bg-clay-100 text-amber-950" : "bg-sage-50 text-sage-900")}
    >
      {problem ? (
        t(`cook.voice.${status}`)
      ) : status === "loading" ? (
        t("cook.voice.loading")
      ) : status === "paused" ? (
        t("cook.voice.paused")
      ) : heard ? (
        <span key={heard.at} className="font-semibold">✓ {t(`cook.voice.cmd.${heard.command}`)}</span>
      ) : hint ? (
        <>
          <span className="font-semibold">{t("cook.voice.listening")}</span> · {t("cook.voice.hint")}
          <span className="hidden text-xs text-sage-700 sm:block short:hidden">{t("cook.voice.private")}</span>
        </>
      ) : (
        <span className="inline-flex items-center gap-2 font-semibold" title={t("cook.voice.hint")}>
          <span className="h-2 w-2 animate-pulse rounded-full bg-sage-500" aria-hidden="true" />
          {t("cook.voice.listening")}
        </span>
      )}
    </div>
  );
}
