"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Heart, Trash2, Trophy } from "lucide-react";
import { addComment, deleteComment, deletePost, setLiked, setWinner } from "@/app/community/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

export function LikeButton({ postId, liked, count }: { postId: string; liked: boolean; count: number }) {
  const t = useT();
  const [on, setOn] = React.useState(liked);
  const shown = count + Number(on) - Number(liked);
  return (
    <button type="button" aria-pressed={on} aria-label={t("comm.like", { count: shown })} onClick={() => { setOn(!on); void setLiked(postId, !on).catch(() => setOn(on)); }} className="inline-flex min-h-10 items-center gap-1.5 hover:text-amber-950">
      <Heart className={cn("h-4 w-4", on && "fill-clay-400 text-clay-400")} aria-hidden="true" />
      <span className="tabular-nums">{shown}</span>
    </button>
  );
}

/** Deletes a post or a comment after a second tap. `backTo` is where to go when the page itself disappears. */
export function DeleteButton({ kind, id, backTo }: { kind: "post" | "comment"; id: string; backTo?: string }) {
  const t = useT();
  const router = useRouter();
  const [armed, setArmed] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const remove = () =>
    start(async () => {
      const result = await (kind === "post" ? deletePost(id) : deleteComment(id));
      if (!result.ok) return setError(result.error);
      if (backTo) router.replace(backTo);
      else router.refresh();
    });
  return (
    <span className="inline-flex items-center gap-3 text-sm">
      <button type="button" disabled={pending} onClick={() => (armed ? remove() : setArmed(true))} className={cn("inline-flex min-h-10 items-center gap-1.5", armed ? "font-semibold text-red-700" : "text-amber-600 hover:text-amber-950")}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />{armed ? t("comm.deleteSure") : t("comm.delete")}
      </button>
      {armed && !pending && <button type="button" onClick={() => setArmed(false)} className="min-h-10 text-amber-600 hover:text-amber-950">{t("comm.keep")}</button>}
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </span>
  );
}

export function WinnerButton({ postId, winner }: { postId: string; winner: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <button type="button" disabled={pending} aria-pressed={winner} onClick={() => start(async () => { await setWinner(postId, !winner); router.refresh(); })} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-sage-700 hover:text-sage-900 disabled:opacity-50">
      <Trophy className="h-4 w-4" aria-hidden="true" />{winner ? t("comm.unpickWinner") : t("comm.pickWinner")}
    </button>
  );
}

export function CommentForm({ postId }: { postId: string }) {
  const t = useT();
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const result = await addComment(postId, text);
          if (!result.ok) return setError(result.error);
          setText("");
          router.refresh();
        });
      }}
      className="space-y-3"
    >
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} required aria-label={t("comm.commentLabel")} placeholder={t("comm.commentLabel")} className="w-full rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3 text-amber-950 placeholder:text-amber-500 focus:border-amber-950 focus:outline-none" />
      <Button type="submit" loading={pending} disabled={!text.trim()}>{t("comm.send")}</Button>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
