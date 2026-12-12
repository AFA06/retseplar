import Link from "next/link";
import { ChefHat, MessageCircle, Trophy } from "lucide-react";
import { LikeButton } from "@/components/community/PostControls";
import type { Locale, TFunction } from "@/i18n/core";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommunityPost } from "@/server/community";

/** One post, short in a list and whole on its own page. Extra controls go in as children. */
export function PostCard({ post: p, t, locale, full = false, showCreator = false, children }: { post: CommunityPost; t: TFunction; locale: Locale; full?: boolean; showCreator?: boolean; children?: React.ReactNode }) {
  const base = `/community/${p.creatorSlug}`;
  const href = `${base}/${p.id}`;
  const Title = full ? "h1" : "h3";
  const closed = p.endsAt !== null && p.endsAt.getTime() <= new Date().getTime();
  return (
    <article className={cn("rounded-[1.75rem] border bg-amber-100/50 p-5 sm:p-6", p.isWinner ? "border-sage-500" : p.kind === "announcement" || p.kind === "challenge" ? "border-amber-700/50" : "border-amber-200")}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-amber-600">
        <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-950">{t(`comm.kind.${p.kind}`)}</span>
        {p.isWinner && <span className="inline-flex items-center gap-1 rounded-full bg-sage-100 px-2.5 py-0.5 text-xs font-semibold text-sage-700"><Trophy className="h-3.5 w-3.5" aria-hidden="true" />{t("comm.winner")}</span>}
        <span className="font-medium text-amber-900">{p.authorName}</span>
        {p.byCreator && <span className="text-xs font-semibold text-amber-800">{t("comm.author")}</span>}
        <span>· {formatRelative(p.createdAt, t, locale)}</span>
        {showCreator && <Link href={base} className="hover:text-amber-950 hover:underline">· {p.creatorName}</Link>}
      </p>
      <Title className={cn("mt-3 break-words font-medium text-amber-950", full ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl")}>
        {full ? p.title : <Link href={href} className="hover:text-amber-700">{p.title}</Link>}
      </Title>
      {p.body && <p className={cn("mt-2 whitespace-pre-line break-words text-amber-900", full ? "text-lg leading-relaxed" : "line-clamp-4")}>{p.body}</p>}
      {p.photoId && (
        // eslint-disable-next-line @next/next/no-img-element -- private photo: the image optimizer has no session and may not see it
        <img src={`/api/community-photos/${p.photoId}`} alt={p.title} loading="lazy" className={cn("mt-4 w-full rounded-2xl object-cover", full ? "max-h-[40rem]" : "max-h-96")} />
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-amber-600">
        <LikeButton postId={p.id} liked={p.liked} count={p.likes} />
        {!full && <Link href={`${href}#comments`} className="inline-flex min-h-10 items-center gap-1.5 hover:text-amber-950"><MessageCircle className="h-4 w-4" aria-hidden="true" />{t("comm.comments", { count: p.comments })}</Link>}
        {p.kind === "challenge" && <span className="inline-flex items-center gap-1.5"><Trophy className="h-4 w-4" aria-hidden="true" />{t("comm.entries", { count: p.entries })}{p.endsAt && ` · ${closed ? t("comm.closed") : t("comm.until", { date: formatDate(p.endsAt, locale) })}`}</span>}
        {p.recipe && <Link href={`/recipes/${p.recipe.slug}`} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-amber-800 hover:underline"><ChefHat className="h-4 w-4" aria-hidden="true" />{p.recipe.title}</Link>}
        {p.challenge && <Link href={`${base}/${p.challenge.id}`} className="inline-flex min-h-10 items-center gap-1.5 font-medium text-amber-800 hover:underline"><Trophy className="h-4 w-4" aria-hidden="true" />{p.challenge.title}</Link>}
        {children}
      </div>
    </article>
  );
}
