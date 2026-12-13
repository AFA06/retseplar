import Link from "next/link";
import { BookOpen, FileText, UsersRound } from "lucide-react";
import { Avatar } from "@/components/community/Avatar";
import type { TFunction } from "@/i18n/core";
import { cn } from "@/lib/utils";

/** The top of a community: whose it is and how many people are in it, over one of the creator's own dishes. */
export function CommunityHeader({ name, slug, avatarUrl, coverUrl, members, posts, t, children }: { name: string; slug: string; avatarUrl: string | null; coverUrl?: string; members: number; posts: number; t: TFunction; children?: React.ReactNode }) {
  return (
    <header className="overflow-hidden rounded-3xl border border-amber-200 bg-amber-100/50">
      <div className="h-28 bg-gradient-to-r from-clay-400 to-sage-600 sm:h-44">
        {/* eslint-disable-next-line @next/next/no-img-element -- a creator's cover can be on any host */}
        {coverUrl && <img src={coverUrl} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 px-4 pb-5 sm:px-6">
        <Avatar name={name} src={avatarUrl} className="-mt-10 h-20 w-20 border-4 border-amber-50 text-3xl sm:-mt-12 sm:h-28 sm:w-28" />
        <div className="min-w-0 flex-1 basis-56 pt-3">
          <h1 className="break-words text-2xl font-medium leading-tight text-amber-950 sm:text-4xl">{t("comm.of", { name })}</h1>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-amber-600">
            <span className="inline-flex items-center gap-1.5"><UsersRound className="h-4 w-4" aria-hidden="true" />{t("comm.members", { count: members })}</span>
            <span className="inline-flex items-center gap-1.5"><FileText className="h-4 w-4" aria-hidden="true" />{t("comm.posts", { count: posts })}</span>
            <Link href={`/creators/${slug}`} className="inline-flex items-center gap-1.5 font-medium text-amber-800 hover:underline"><BookOpen className="h-4 w-4" aria-hidden="true" />{t("comm.recipesOf", { name })}</Link>
          </p>
        </div>
        {children}
      </div>
    </header>
  );
}

/** A box in the side column. */
export function SideCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-amber-200 bg-amber-100/50 p-5">
      <h2 className="text-lg font-medium text-amber-950">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function FamilyRules({ t }: { t: TFunction }) {
  return (
    <SideCard title={t("comm.rules.title")}>
      <ol className="space-y-2.5 text-sm text-amber-900">
        {[1, 2, 3].map((n) => (
          <li key={n} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage-100 text-xs font-semibold text-sage-900" aria-hidden="true">{n}</span>{t(`comm.rules.${n}`)}</li>
        ))}
      </ol>
    </SideCard>
  );
}

/** One line per community in the side column. */
export function CommunityRow({ href, name, avatarUrl, facts, badge }: { href: string; name: string; avatarUrl?: string | null; facts: string; badge?: string }) {
  return (
    <Link href={href} className="-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 hover:bg-amber-200/60">
      <Avatar name={name} src={avatarUrl} />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block truncate font-semibold text-amber-950">{name}</span>
        <span className="block truncate text-amber-600">{facts}</span>
      </span>
      {badge && <span className="shrink-0 rounded-full bg-sage-100 px-2.5 py-0.5 text-xs font-semibold text-sage-700">{badge}</span>}
    </Link>
  );
}

/** New or top, as two joined tabs. */
export function SortTabs({ sort, href, t }: { sort: "new" | "top"; href: (sort: "new" | "top") => string; t: TFunction }) {
  return (
    <nav aria-label={t("comm.sort.label")} className="inline-flex w-fit rounded-full border border-amber-200 p-1">
      {(["new", "top"] as const).map((s) => (
        <Link key={s} href={href(s)} scroll={false} aria-current={s === sort ? "page" : undefined} className={cn("flex h-9 items-center rounded-full px-4 text-sm", s === sort ? "bg-amber-200 font-semibold text-amber-950" : "text-amber-600 hover:text-amber-950")}>
          {t(`comm.sort.${s}`)}
        </Link>
      ))}
    </nav>
  );
}
