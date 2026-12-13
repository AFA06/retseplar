import { cn } from "@/lib/utils";

const TONES = ["bg-clay-400 text-white", "bg-sage-600 text-amber-50", "bg-amber-700 text-amber-50", "bg-sage-100 text-sage-900", "bg-amber-300 text-amber-950"];

/** A person in the community: their photo if there is one, otherwise their first letter in a colour of their own. */
export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- a creator's avatar can be on any host
    return <img src={src} alt="" className={cn("h-9 w-9 shrink-0 rounded-full object-cover", className)} />;
  }
  const tone = TONES[[...name].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0) % TONES.length];
  return (
    <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold", tone, className)}>
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}
