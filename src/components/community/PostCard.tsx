import Link from "next/link";
import { ChefHat, MessageCircle, Trophy } from "lucide-react";
import { Avatar } from "@/components/community/Avatar";
import { LikeButton } from "@/components/community/PostControls";
import type { Locale, TFunction } from "@/i18n/core";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CommunityPost, PostKind } from "@/server/community";

/** Each kind of topic has its own colour, so the feed can be read at a glance. */
const FLAIR: Record<PostKind, string> = {
  discussion: "bg-amber-200 text-amber-950",
  question: "bg-sage-100 text-sage-900",
  result: "bg-sage-600 text-amber-50",
  announcement: "bg-clay-400 text-white",
  challenge: "bg-amber-700 text-amber-50",
};

/** One topic, short in a list and whole on its own page. Extra controls go in as children. */
export function PostCard({ post: p, t, locale, full = false, showCreator = false, children }: { post: CommunityPost; t: TFunction; locale: Locale; full?: boolean; showCreator?: boolean; children?: React.ReactNode }) {
  const base = `/community/${p.creatorSlug}`;
  const href = `${base}/${p.id}`;
  const Title = full ? "h1" : "h3";
  const closed = p.endsAt !== null && p.endsAt.getTime() <= new Date().getTime();
  const pill = "inline-flex h-10 max-w-full items-center gap-1.5 rounded-full bg-amber-200/70 px-3.5 font-medium text-amber-900 transition-colors hover:bg-amber-200";
  return (
    <article className={cn("rounded-3xl border bg-amber-100/50 p-4 transition-colors sm:p-5", p.isWinner ? "border-sage-500" : "border-amber-200", !full && "hover:border-amber-400")}>
      <div className="flex items-center gap-3">
        <Avatar name={p.authorName} src={p.byCreator ? p.creatorAvatarUrl : null} />
        <div className="min-w-0 flex-1 text-sm leading-tight">
          <p className="flex flex-wrap items-center gap-x-2">
            <span className="break-words font-semibold text-amber-950">{p.authorName}</span>
            {p.byCreator && <span className="rounded-full bg-clay-400 px-2 py-0.5 text-[0.7rem] font-semibold text-white">{t("comm.author")}</span>}
          </p>
          <p className="mt-0.5 text-amber-600">
            {showCreator && <><Link href={base} className="font-medium text-amber-800 hover:underline">{p.creatorName}</Link> · </>}
            {formatRelative(p.createdAt, t, locale)}
          </p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", FLAIR[p.kind])}>{t(`comm.kind.${p.kind}`)}</span>
      </div>
      {p.isWinner && <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-sage-100 px-2.5 py-0.5 text-xs font-semibold text-sage-700"><Trophy className="h-3.5 w-3.5" aria-hidden="true" />{t("comm.winner")}</p>}
      <Title className={cn("mt-3 break-words font-medium leading-snug text-amber-950", full ? "text-2xl sm:text-4xl" : "text-xl sm:text-2xl")}>
        {full ? p.title : <Link href={href} className="hover:text-amber-700">{p.title}</Link>}
      </Title>
      {p.body && <p className={cn("mt-2 whitespace-pre-line break-words text-amber-900", full ? "text-lg leading-relaxed" : "line-clamp-3")}>{p.body}</p>}
      {p.photoId && (
        <PhotoFrame href={full ? null : href}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo: the image optimizer has no session and may not see it */}
          <img src={`/api/community-photos/${p.photoId}`} alt={p.title} loading="lazy" className={cn("mx-auto w-full rounded-2xl", full ? "max-h-[40rem] object-contain" : "max-h-[26rem] object-cover")} />
        </PhotoFrame>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <LikeButton postId={p.id} liked={p.liked} count={p.likes} />
        <Link href={full ? "#comments" : `${href}#comments`} className={pill}><MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />{t("comm.comments", { count: p.comments })}</Link>
        {p.kind === "challenge" && <span className={cn(pill, "hover:bg-amber-200/70")}><Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />{t("comm.entries", { count: p.entries })}{p.endsAt && ` · ${closed ? t("comm.closed") : t("comm.until", { date: formatDate(p.endsAt, locale) })}`}</span>}
        {p.recipe && <Link href={`/recipes/${p.recipe.slug}`} className={pill}><ChefHat className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{p.recipe.title}</span></Link>}
        {p.challenge && <Link href={`${base}/${p.challenge.id}`} className={pill}><Trophy className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{p.challenge.title}</span></Link>}
        {children}
      </div>
    </article>
  );
}

/** In the feed the photo opens the topic; on the topic's own page it is just the photo. */
function PhotoFrame({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href ? <Link href={href} tabIndex={-1} aria-hidden="true" className="mt-4 block">{children}</Link> : <div className="mt-4">{children}</div>;
}
