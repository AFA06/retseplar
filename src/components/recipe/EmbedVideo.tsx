"use client";

import * as React from "react";
import { STEP_VIDEO, onVideoOrder } from "@/lib/step-video";

interface Props {
  kind: "youtube" | "vimeo";
  embedUrl: string;
  title: string;
}

const ENDED = 0;
const PLAYING = 1;
const BUFFERING = 3;
/** If a video with sound has not started by then, the browser is holding it back; it may start without sound. */
const START_WAIT_MS = 2500;

/**
 * A YouTube or Vimeo video that can also be started and stopped from outside (see lib/step-video), by the messages
 * both players understand. Nothing is loaded from them besides the frame itself.
 */
export function EmbedVideo({ kind, embedUrl, title }: Props) {
  const frame = React.useRef<HTMLIFrameElement>(null);
  const url = React.useMemo(() => {
    const u = new URL(embedUrl);
    if (kind === "youtube") {
      u.searchParams.set("enablejsapi", "1");
      u.searchParams.set("playsinline", "1");
      u.searchParams.set("rel", "0");
    }
    return u;
  }, [embedUrl, kind]);

  React.useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const { origin } = url;
    const send = (message: object) => element.contentWindow?.postMessage(JSON.stringify(message), origin);
    if (kind === "vimeo") return onVideoOrder(element, (order) => send({ method: order === "play" ? "play" : "pause" }));

    const start = Number(url.searchParams.get("start") ?? 0);
    const command = (func: string, ...args: unknown[]) => send({ event: "command", func, args });
    let state: number | null = null;
    let started = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    // YouTube reports what it is doing once it has been told somebody is listening.
    const listen = () => send({ event: "listening", id: 1, channel: "widget" });
    const onMessage = (event: MessageEvent) => {
      if (event.source !== element.contentWindow || event.origin !== origin || typeof event.data !== "string") return;
      try {
        const now = (JSON.parse(event.data) as { info?: { playerState?: number } | null }).info?.playerState;
        if (typeof now !== "number") return;
        state = now;
        if (now === PLAYING || now === BUFFERING) started = true;
      } catch {
        // Not a message for us.
      }
    };
    window.addEventListener("message", onMessage);
    element.addEventListener("load", listen);
    listen();
    const forget = onVideoOrder(element, (order) => {
      clearTimeout(waiting);
      if (order === "stop") return command("pauseVideo");
      started = state === PLAYING;
      listen();
      // A part that has played to its end starts over at its own beginning, not at the beginning of the video.
      if (state === ENDED) command("seekTo", start, true);
      command("playVideo");
      waiting = setTimeout(() => {
        if (started) return;
        command("mute");
        command("playVideo");
      }, START_WAIT_MS);
    });
    return () => {
      clearTimeout(waiting);
      window.removeEventListener("message", onMessage);
      element.removeEventListener("load", listen);
      forget();
    };
  }, [kind, url]);

  return (
    <iframe
      ref={frame}
      {...STEP_VIDEO}
      src={url.toString()}
      title={title}
      loading="lazy"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      allowFullScreen
      className="h-full w-full"
    />
  );
}
