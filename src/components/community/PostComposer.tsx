"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Camera, Plus, X } from "lucide-react";
import { createPost, type PostInput } from "@/app/community/actions";
import { Avatar } from "@/components/community/Avatar";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { resizeToJpeg } from "@/lib/image-resize";
import { cn } from "@/lib/utils";

type Kind = PostInput["kind"];
/** Stays under the server's limit (and the size a server action accepts) with room to spare. */
const MAX_BASE64 = 700_000;
const field = "w-full rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3 text-amber-950 placeholder:text-amber-500 focus:border-amber-950 focus:outline-none";

interface Props {
  /** The community the post goes to, or several to choose from. */
  communities: { id: string; name: string }[];
  /** Who is writing, for the closed form's avatar. */
  me: { name: string; avatarUrl?: string | null };
  canModerate: boolean;
  recipes: { id: string; title: string }[];
  /** Set on a challenge's page: the post becomes an entry to it. */
  challengeId?: string;
  /** Opened from a finished recipe: ready to share the result. */
  shareRecipeId?: string;
}

/** Writes a post. Closed to one line until it is needed. */
export function PostComposer({ communities, me, canModerate, recipes, challengeId, shareRecipeId }: Props) {
  const t = useT();
  const router = useRouter();
  const kinds: Kind[] = canModerate ? ["discussion", "question", "result", "announcement", "challenge"] : ["discussion", "question", "result"];
  const [open, setOpen] = React.useState(!!shareRecipeId);
  const [creatorId, setCreatorId] = React.useState(communities[0].id);
  const [kind, setKind] = React.useState<Kind>(challengeId || shareRecipeId ? "result" : "discussion");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [recipeId, setRecipeId] = React.useState(shareRecipeId ?? "");
  const [days, setDays] = React.useState("7");
  const [photo, setPhoto] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const file = React.useRef<HTMLInputElement>(null);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="group flex w-full items-center gap-3 rounded-3xl border border-amber-200 bg-amber-100/50 p-3 text-left sm:p-4">
        <Avatar name={me.name} src={me.avatarUrl} />
        <span className="min-w-0 flex-1 truncate rounded-full border border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-600 group-hover:border-amber-950">{challengeId ? t("comm.enter") : t("comm.start")}</span>
        <span className="hidden h-11 items-center gap-1.5 rounded-full bg-clay-400 px-4 text-sm font-semibold text-white sm:flex"><Plus className="h-4 w-4" aria-hidden="true" />{t("comm.newTopic")}</span>
      </button>
    );
  }

  const pick = async (picked: File | undefined) => {
    if (!picked) return;
    setError(null);
    try {
      setPhoto(await resizeToJpeg(picked, 1280, MAX_BASE64));
    } catch {
      setError(t("review.photoFail"));
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const result = await createPost({ creatorId, kind, title, body, recipeId: recipeId || null, challengeId: challengeId ?? null, days: kind === "challenge" ? Number(days) : null, photo });
      if (!result.ok) return setError(result.error);
      setOpen(false);
      setTitle("");
      setBody("");
      setPhoto(null);
      router.push(result.href);
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-[1.75rem] border border-amber-200 bg-amber-50 p-5 sm:p-6">
      {!challengeId && (
        <div role="radiogroup" aria-label={t("comm.kindLabel")} className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn("min-h-10 rounded-full border px-4 text-sm", kind === k ? "border-amber-700 bg-amber-700 font-semibold text-amber-50" : "border-amber-300 text-amber-900 hover:border-amber-950")}>
              {t(`comm.kind.${k}`)}
            </button>
          ))}
        </div>
      )}
      {communities.length > 1 && (
        <label className="block text-sm font-medium text-amber-950">
          {t("comm.where")}
          <select value={creatorId} onChange={(e) => setCreatorId(e.target.value)} className={cn(field, "mt-1.5 font-normal")}>
            {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={140} aria-label={t("comm.titleLabel")} placeholder={t("comm.titleLabel")} className={cn(field, "text-lg")} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={5000} aria-label={t("comm.bodyLabel")} placeholder={t("comm.bodyLabel")} className={field} />
      <div className="grid gap-4 sm:grid-cols-2">
        {recipes.length > 0 && !challengeId && (
          <label className="text-sm font-medium text-amber-950">
            {t("comm.recipe")}
            <select value={recipeId} onChange={(e) => setRecipeId(e.target.value)} className={cn(field, "mt-1.5 font-normal")}>
              <option value="">—</option>
              {recipes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
          </label>
        )}
        {kind === "challenge" && (
          <label className="text-sm font-medium text-amber-950">
            {t("comm.days")}
            <input type="number" min={1} max={90} required value={days} onChange={(e) => setDays(e.target.value)} className={cn(field, "mt-1.5 font-normal")} />
          </label>
        )}
      </div>
      {photo && (
        <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- preview of the photo just picked */}
          <img src={`data:image/jpeg;base64,${photo}`} alt="" className="max-h-60 rounded-2xl" />
          <button type="button" onClick={() => setPhoto(null)} aria-label={t("comm.removePhoto")} className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-ink/80 text-paper"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={pending}>{t("comm.publish")}</Button>
        <Button type="button" size="lg" variant="outline" onClick={() => file.current?.click()}><Camera className="h-4 w-4" aria-hidden="true" />{t("comm.photo")}</Button>
        <Button type="button" size="lg" variant="ghost" onClick={() => setOpen(false)}>{t("comm.keep")}</Button>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
