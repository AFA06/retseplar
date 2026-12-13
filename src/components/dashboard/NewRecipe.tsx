"use client";

import * as React from "react";
import { Sparkles, TriangleAlert, Upload } from "lucide-react";
import { EMPTY_RECIPE, RecipeEditor, type EditorInitial } from "@/components/dashboard/RecipeEditor";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { MEDIA_RULES, maxMegabytes } from "@/lib/media";
import { UploadError, discardMedia, uploadMedia } from "@/lib/media-upload";
import { youtubeId, type ImportedRecipe } from "@/lib/recipe-import";
import { VideoWorkError, compressVideo, cutClip, needsCompression, videoDuration } from "@/lib/video-process";

type Editor = React.ComponentProps<typeof RecipeEditor>;
type Busy = { step: "shrink" | "upload"; percent: number } | { step: "read" } | { step: "cut"; n: number; total: number };

/** A part the model placed a second or two long shows nothing useful. */
const MIN_CLIP_SECONDS = 2;

/** The new-recipe page: start from an empty form, or let AI fill it from a cooking video first. */
export function NewRecipe({ save, basePath, sidebar, canImport }: Pick<Editor, "save" | "basePath" | "sidebar"> & { canImport: boolean }) {
  const t = useT();
  const [link, setLink] = React.useState("");
  const [busy, setBusy] = React.useState<Busy | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [imported, setImported] = React.useState<{ n: number; initial: EditorInitial; review: ImportedRecipe["review"] } | null>(null);
  const picker = React.useRef<HTMLInputElement>(null);
  const running = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => running.current?.abort(), []);

  const run = async (source: string | File) => {
    const abort = new AbortController();
    running.current = abort;
    setError(null);
    let uploaded: string | null = null;
    try {
      if (typeof source !== "string") {
        setBusy({ step: needsCompression(source) ? "shrink" : "upload", percent: 0 });
        const ready = await compressVideo(source, { signal: abort.signal, onProgress: (f) => setBusy({ step: "shrink", percent: Math.round(f * 100) }) });
        setBusy({ step: "upload", percent: 0 });
        uploaded = await uploadMedia("video", ready, { signal: abort.signal, onProgress: (f) => setBusy({ step: "upload", percent: Math.round(f * 100) }) });
      }
      setBusy({ step: "read" });
      const response = await fetch("/api/recipe-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: uploaded ?? source }), signal: abort.signal });
      const body = (await response.json().catch(() => null)) as (ImportedRecipe & { error?: string }) | null;
      if (!response.ok || !body) throw new UploadError(body?.error ?? t("imp.err.busy"));
      if (typeof source !== "string") await cutIntoSteps(source, body, abort.signal);
      setImported((p) => ({ n: (p?.n ?? 0) + 1, initial: { ...body.recipe, id: null, status: "draft" }, review: body.review }));
    } catch (problem) {
      if (uploaded) discardMedia(uploaded);
      if (!abort.signal.aborted) setError(problem instanceof UploadError ? problem.message : problem instanceof VideoWorkError ? t(`up.work.${problem.reason}`, { mb: maxMegabytes("video") }) : t("imp.err.busy"));
    } finally {
      if (running.current === abort) setBusy(null);
    }
  };

  /**
   * Gives every step its own clip, cut out of the creator's video. The recipe itself is already read by now, so a
   * clip that cannot be made is left out and listed for the creator instead of losing everything.
   */
  const cutIntoSteps = async (source: File, body: ImportedRecipe, signal: AbortSignal) => {
    const missing: number[] = [];
    const length = await videoDuration(source, signal).catch(() => null);
    signal.throwIfAborted();
    for (const [n, part] of body.parts.entries()) {
      if (!part) continue; // already listed as having no moment in the video
      setBusy({ step: "cut", n: n + 1, total: body.parts.length });
      const end = length === null ? null : Math.min(part.end ?? length, length);
      try {
        if (end === null || end - part.start < MIN_CLIP_SECONDS) throw new VideoWorkError("failed");
        const clip = await cutClip(source, { start: part.start, end }, { signal });
        body.recipe.steps[n].videoUrl = await uploadMedia("video", clip, { signal });
      } catch {
        if (signal.aborted) {
          for (const step of body.recipe.steps) if (step.videoUrl) discardMedia(step.videoUrl);
          throw new DOMException("aborted", "AbortError");
        }
        missing.push(n + 1);
      }
    }
    if (missing.length > 0) body.review.push({ key: "imp.check.clips", vars: { list: missing.join(", ") } });
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!MEDIA_RULES.video.types.includes(file.type)) return setError(t("err.videoType"));
    void run(file);
  };

  return (
    <div className="space-y-6">
      {canImport && (
        <section aria-labelledby="import-title" className="rounded-[1.75rem] border border-sage-200 bg-sage-50 p-5 sm:p-7">
          <h2 id="import-title" className="flex items-center gap-2.5 font-serif text-2xl font-medium text-amber-950">
            <Sparkles className="h-5 w-5 text-sage-600" aria-hidden="true" />
            {t("imp.title")}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-amber-900">{t("imp.text")}</p>
          {busy ? (
            <div className="mt-5 flex flex-wrap items-center gap-4" role="status">
              <p className="font-medium text-amber-950">{busy.step === "shrink" ? t("up.shrinking", { pct: busy.percent }) : busy.step === "upload" ? t("imp.uploading", { pct: busy.percent }) : busy.step === "cut" ? t("imp.cutting", { n: busy.n, total: busy.total }) : t("imp.reading")}</p>
              <Button type="button" variant="ghost" size="sm" onClick={() => { running.current?.abort(); setBusy(null); }}>{t("imp.cancel")}</Button>
            </div>
          ) : (
            <form
              className="mt-5 flex flex-col gap-3 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (youtubeId(link)) void run(link.trim());
                else setError(t("imp.err.link"));
              }}
            >
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                aria-label={t("imp.link")}
                placeholder="https://youtube.com/watch?v=…"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-amber-300 bg-amber-100 px-4 text-amber-950 placeholder:text-amber-500 focus:border-amber-950 focus:outline-none"
              />
              <Button type="submit" size="lg" disabled={!link.trim()}>{t("imp.go")}</Button>
              <Button type="button" size="lg" variant="outline" onClick={() => picker.current?.click()}><Upload className="h-4 w-4" aria-hidden="true" />{t("imp.upload")}</Button>
              <input ref={picker} type="file" accept={MEDIA_RULES.video.types.join(",")} className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            </form>
          )}
          <p className="mt-3 text-xs text-amber-600">{t("imp.note", { mb: maxMegabytes("video") })}</p>
          {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
        </section>
      )}

      {imported && (
        <section role="status" className="rounded-[1.75rem] border border-clay-400 bg-clay-100/60 p-5 text-amber-950 sm:p-7">
          <h2 className="flex items-center gap-2.5 font-serif text-xl font-medium"><TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />{t("imp.reviewTitle")}</h2>
          <p className="mt-1.5 text-sm">{t("imp.reviewText")}</p>
          {imported.review.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
              {imported.review.map((note, i) => <li key={i}>{"key" in note ? t(note.key, note.vars) : note.text}</li>)}
            </ul>
          )}
        </section>
      )}

      {/* A new key starts the form over with what the video gave. */}
      <RecipeEditor key={imported?.n ?? 0} initial={imported?.initial ?? EMPTY_RECIPE} save={save} basePath={basePath} sidebar={sidebar} imported={!!imported} />
    </div>
  );
}
