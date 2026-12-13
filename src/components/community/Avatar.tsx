"use client";

import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const TONES = ["bg-clay-400 text-white", "bg-sage-600 text-amber-50", "bg-amber-700 text-amber-50", "bg-sage-100 text-sage-900", "bg-amber-300 text-amber-950"];

interface Props {
  name: string;
  src?: string | null;
  className?: string;
  /** The largest it is shown, in pixels. */
  size?: number;
  priority?: boolean;
}

/**
 * A person: their photo if there is one that opens, otherwise their first letter in a colour of their own. A link
 * that turns out not to be a picture therefore never shows as a broken image.
 */
export function Avatar({ name, src, className, size = 112, priority = false }: Props) {
  const [broken, setBroken] = React.useState<string | null>(null);
  // The picture may already have failed before this code arrived in the browser; then no error event comes.
  const check = React.useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setBroken(img.dataset.src ?? null);
  }, []);
  if (src && src !== broken) {
    return (
      <Image
        ref={check}
        data-src={src}
        src={src}
        alt=""
        width={size}
        height={size}
        priority={priority}
        unoptimized={src.startsWith("http:")}
        onError={() => setBroken(src)}
        className={cn("h-9 w-9 shrink-0 rounded-full object-cover", className)}
      />
    );
  }
  const tone = TONES[[...name].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0) % TONES.length];
  return (
    <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold", tone, className)}>
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}
