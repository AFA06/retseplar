"use client";

import { Loader2, Mic, MicOff } from "lucide-react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { VoiceCommand } from "@/lib/voice-commands";
import type { VoiceStatus } from "@/components/recipe/cooking/useVoiceCommands";

const isOn = (status: VoiceStatus) => status === "loading" || status === "listening" || status === "paused";

/** The microphone button in the cooking top bar. */
export function VoiceButton({ status, onToggle }: { status: VoiceStatus; onToggle: () => void }) {
  const t = useT();
  const on = isOn(status);
  const Icon = status === "loading" ? Loader2 : on ? Mic : MicOff;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? t("cook.voice.turnOff") : t("cook.voice.turnOn")}
      title={on ? t("cook.voice.turnOff") : t("cook.voice.turnOn")}
      className={cn(
        "relative flex h-12 w-12 items-center justify-center rounded-full transition-colors hover:bg-amber-100",
        status === "listening" ? "bg-amber-700 text-amber-50 hover:bg-amber-800" : on ? "bg-amber-100 text-amber-700" : "text-amber-900",
      )}
    >
      <Icon className={cn("h-5 w-5", status === "loading" && "animate-spin")} aria-hidden="true" />
      {status === "listening" && <span className="absolute right-2 top-2 h-2 w-2 animate-pulse rounded-full bg-sage-500" aria-hidden="true" />}
    </button>
  );
}

/** What voice control is doing, and the last command it acted on. Read out by screen readers too. */
export function VoiceStatusBar({ status, heard }: { status: VoiceStatus; heard: { command: VoiceCommand; at: number } | null }) {
  const t = useT();
  if (status === "off") return null;
  const problem = status === "denied" || status === "unsupported" || status === "error";
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("mx-auto mt-2 max-w-6xl rounded-2xl px-4 py-2 text-center text-sm sm:text-base", problem ? "bg-clay-100 text-amber-950" : "bg-sage-50 text-sage-900")}
    >
      {problem ? (
        t(`cook.voice.${status}`)
      ) : status === "loading" ? (
        t("cook.voice.loading")
      ) : status === "paused" ? (
        t("cook.voice.paused")
      ) : heard ? (
        <span key={heard.at} className="font-semibold">✓ {t(`cook.voice.cmd.${heard.command}`)}</span>
      ) : (
        <>
          <span className="font-semibold">{t("cook.voice.listening")}</span> · {t("cook.voice.hint")}
          <span className="block text-xs text-sage-700">{t("cook.voice.private")}</span>
        </>
      )}
    </div>
  );
}
