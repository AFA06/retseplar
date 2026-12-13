"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowBigUp, MessageCircle, Trash2, Trophy } from "lucide-react";
import { addComment, deleteComment, deletePost, setLiked, setWinner } from "@/app/community/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** The vote on a post: one press up, another takes it back. */
export function LikeButton({ postId, liked, count }: { postId: string; liked: boolean; count: number }) {
  const t = useT();
  const [on, setOn] = React.useState(liked);
  const shown = count + Number(on) - Number(liked);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t("comm.like", { count: shown })}
      onClick={() => {
        setOn(!on);
        void setLiked(postId, !on).catch(() => setOn(on));
      }}
      className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 font-semibold transition-colors", on ? "bg-clay-400 text-white" : "bg-amber-200/70 text-amber-900 hover:bg-amber-200")}
    >
      <ArrowBigUp className={cn("h-5 w-5", on && "fill-current")} aria-hidden="true" />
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

/** Writes a comment under a post, or an answer to another comment. */
export function CommentForm({ postId, parentId = null, onDone }: { postId: string; parentId?: string | null; onDone?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const label = parentId ? t("comm.replyLabel") : t("comm.commentLabel");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const result = await addComment(postId, text, parentId);
          if (!result.ok) return setError(result.error);
          setText("");
          router.refresh();
          onDone?.();
        });
      }}
      className="rounded-2xl border border-amber-300 bg-amber-100 focus-within:border-amber-950"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={parentId ? 2 : 3}
        maxLength={2000}
        required
        autoFocus={!!parentId}
        aria-label={label}
        placeholder={label}
        className="block w-full resize-y bg-transparent px-4 pt-3 text-amber-950 placeholder:text-amber-500 focus:outline-none"
      />
      <div className="flex items-center justify-end gap-2 p-2">
        {error && <p role="alert" className="mr-auto pl-2 text-sm font-medium text-red-700">{error}</p>}
        {onDone && <Button type="button" variant="ghost" size="sm" onClick={onDone}>{t("comm.keep")}</Button>}
        <Button type="submit" size="sm" loading={pending} disabled={!text.trim()}>{t("comm.send")}</Button>
      </div>
    </form>
  );
}

/** "Reply" under a comment, which opens the form in place. */
export function ReplyButton({ postId, parentId }: { postId: string; parentId: string }) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  if (open) return <div className="w-full pt-1"><CommentForm postId={postId} parentId={parentId} onDone={() => setOpen(false)} /></div>;
  return (
    <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-amber-600 hover:text-amber-950">
      <MessageCircle className="h-4 w-4" aria-hidden="true" />{t("comm.reply")}
    </button>
  );
}
