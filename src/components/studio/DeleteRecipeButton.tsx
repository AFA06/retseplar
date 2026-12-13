"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteOwnRecipe } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

interface Props {
  recipeId: string;
  title: string;
  /** Where to go once it is gone; on the list itself the card simply disappears. */
  leaveTo?: string;
  className?: string;
}

/** Deletes the creator's own recipe. The first press asks, in a window over the page; the second one deletes. */
export function DeleteRecipeButton({ recipeId, title, leaveTo, className }: Props) {
  const t = useT();
  const router = useRouter();
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const titleId = React.useId();

  const remove = () =>
    startTransition(async () => {
      const result = await deleteOwnRecipe(recipeId);
      if (result.error) return setError(result.error);
      dialog.current?.close();
      if (leaveTo) router.replace(leaveTo);
      router.refresh();
    });

  return (
    <>
      <Button
        type="button"
        size="md"
        variant="ghost"
        className={cn("text-red-700 hover:bg-red-600/10", className)}
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t("common.delete")}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl border border-amber-200 bg-amber-50 p-6 text-left text-amber-950 backdrop:bg-ink/70"
      >
        <h2 id={titleId} className="font-serif text-2xl font-medium leading-snug">{t("studio.del.title")}</h2>
        <p className="mt-2 break-words font-semibold">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-amber-600">{t("studio.del.text")}</p>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" variant="destructive" loading={pending} onClick={remove}>{t("cookbook.yesDelete")}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>{t("common.cancel")}</Button>
        </div>
      </dialog>
    </>
  );
}
