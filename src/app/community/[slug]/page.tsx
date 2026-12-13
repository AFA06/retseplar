import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { CommunityHeader, FamilyRules, SideCard, SortTabs } from "@/components/community/CommunityBits";
import { FilterPills, Pager } from "@/components/community/Filters";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
import { SubscribeBox } from "@/components/subscription/SubscribeBox";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { getLocale, getT } from "@/i18n/server";
import { schema } from "@/db";
import { formatPrice } from "@/lib/format";
import { getCurrentUser } from "@/server/auth";
import { countPosts, getCommunityCreator, getMembership, listCommunityRecipes, listPosts, type PostKind } from "@/server/community";
import { getSubscriptionView } from "@/server/subscription-view";
import { countMembers } from "@/server/subscriptions";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ kind?: string; sort?: string; page?: string; share?: string }>;
}

export const dynamic = "force-dynamic";
const KINDS = schema.communityPostKindEnum.enumValues;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, creator] = await Promise.all([getT(), params.then((p) => getCommunityCreator({ slug: p.slug }))]);
  return creator ? { title: t("comm.of", { name: creator.name }), description: creator.bio, alternates: { canonical: `/community/${creator.slug}` } } : { title: t("creator.notFound") };
}

export default async function CreatorCommunityPage({ params, searchParams }: Props) {
  const [{ slug }, sp, user, t, locale] = await Promise.all([params, searchParams, getCurrentUser(), getT(), getLocale()]);
  const creator = await getCommunityCreator({ slug });
  if (!creator) notFound();
  const membership = await getMembership(user, creator);
  const base = `/community/${creator.slug}`;
  const [members, mine] = await Promise.all([countMembers([creator.id]), membership?.canModerate ? null : getSubscriptionView(user, creator.id, t, locale)]);
  const subscribe = !membership?.canModerate && (
    <SubscribeBox creatorId={creator.id} creatorName={creator.name} priceText={creator.price && creator.telegram ? formatPrice(creator.price, "UZS", t) : null} isLoggedIn={!!user} returnTo={base} mine={mine} />
  );

  const [counts, recipes] = await Promise.all([countPosts([creator.id]), listCommunityRecipes(creator.id)]);
  const posts = counts.get(creator.id) ?? 0;
  const header = <CommunityHeader name={creator.name} slug={creator.slug} avatarUrl={creator.avatarUrl} coverUrl={recipes[0]?.coverUrl} members={members.get(creator.id) ?? 0} posts={posts} t={t} />;
  const canJoin = !!creator.price && !!creator.telegram;

  // Outsiders see that the community exists and how to join; not a single post reaches their browser.
  if (!user || !membership) {
    return (
      <Container size="md" className="space-y-6 py-6 lg:py-10">
        {header}
        {creator.bio && <p className="max-w-2xl text-lg text-amber-900">{creator.bio}</p>}
        <p className="flex items-start gap-3 rounded-2xl bg-amber-100 px-5 py-4 text-amber-950"><Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{t("comm.private", { count: posts })}</p>
        {subscribe}
        {!canJoin && <p className="text-amber-600">{t("comm.notOpen", { name: creator.name })}</p>}
        <FamilyRules t={t} />
      </Container>
    );
  }

  const kind = KINDS.find((k) => k === sp.kind) as PostKind | undefined;
  const sort = sp.sort === "top" ? "top" : "new";
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const { items, hasMore } = await listPosts(user.id, { creatorIds: [creator.id], kind, sort, page });
  const href = (over: { kind?: PostKind | null; sort?: string; page?: number }) => {
    const q = new URLSearchParams();
    const k = over.kind === undefined ? kind : over.kind;
    if (k) q.set("kind", k);
    if ((over.sort ?? sort) === "top") q.set("sort", "top");
    if (over.page && over.page > 1) q.set("page", String(over.page));
    return `${base}${q.size ? `?${q}` : ""}`;
  };

  return (
    <Container size="lg" className="space-y-6 py-6 lg:py-10">
      {header}
      {membership.isOwner && !canJoin && (
        <div role="alert" className="flex flex-col gap-4 rounded-3xl border border-clay-400/50 bg-clay-100/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium text-amber-950">{t("comm.ownerNoPrice")}</p>
          <Button asChild size="lg" className="shrink-0"><Link href={creator.telegram ? "/dashboard/members" : "/dashboard/profile#telegram"}>{t("comm.ownerSetPrice")}</Link></Button>
        </div>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <section aria-label={t("comm.latest")} className="min-w-0 space-y-4">
          <PostComposer communities={[creator]} me={{ name: user.name, avatarUrl: membership.isOwner ? creator.avatarUrl : null }} canModerate={membership.canModerate} recipes={recipes} shareRecipeId={recipes.find((r) => r.slug === sp.share)?.id} />
          <div className="flex flex-wrap items-center gap-3">
            <SortTabs sort={sort} href={(s) => href({ sort: s })} t={t} />
            <FilterPills label={t("comm.kindLabel")} items={[{ href: href({ kind: null }), label: t("comm.all"), active: !kind }, ...KINDS.map((k) => ({ href: href({ kind: k }), label: t(`comm.kind.${k}`), active: kind === k }))]} />
          </div>
          {items.length === 0 ? <p className="py-8 text-amber-600">{t("comm.empty")}</p> : items.map((p) => <PostCard key={p.id} post={p} t={t} locale={locale} />)}
          <Pager page={page} hasMore={hasMore} href={(p) => href({ page: p })} t={t} />
        </section>
        <aside className="space-y-4 lg:sticky lg:top-20">
          {subscribe}
          {creator.bio && <SideCard title={t("comm.about")}><p className="whitespace-pre-line break-words text-sm leading-relaxed text-amber-900">{creator.bio}</p></SideCard>}
          <FamilyRules t={t} />
        </aside>
      </div>
    </Container>
  );
}
