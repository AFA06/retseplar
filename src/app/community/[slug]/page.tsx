import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { FilterPills, Pager } from "@/components/community/Filters";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
import { SubscribeBox } from "@/components/subscription/SubscribeBox";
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
  searchParams: Promise<{ kind?: string; page?: string; share?: string }>;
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

  const header = (
    <header>
      <Link href={`/creators/${creator.slug}`} className="text-sm font-medium text-amber-700 hover:underline">{creator.name}</Link>
      <h1 className="mt-2 break-words text-4xl font-medium text-amber-950 sm:text-5xl">{t("comm.of", { name: creator.name })}</h1>
      <p className="mt-3 text-amber-600">{t("comm.members", { count: members.get(creator.id) ?? 0 })}</p>
    </header>
  );

  // Outsiders see that the community exists and how to join; not a single post reaches their browser.
  if (!user || !membership) {
    const posts = (await countPosts([creator.id])).get(creator.id) ?? 0;
    return (
      <Container size="sm" className="space-y-8 py-10 lg:py-16">
        {header}
        <p className="flex items-start gap-3 rounded-2xl bg-amber-100 px-5 py-4 text-amber-950"><Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{t("comm.private", { count: posts })}</p>
        {subscribe}
        {!creator.price && <p className="text-amber-600">{t("comm.notOpen", { name: creator.name })}</p>}
      </Container>
    );
  }

  const kind = KINDS.find((k) => k === sp.kind) as PostKind | undefined;
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const [{ items, hasMore }, recipes] = await Promise.all([listPosts(user.id, { creatorIds: [creator.id], kind, page }), listCommunityRecipes(creator.id)]);
  const href = (p: number) => `${base}?${new URLSearchParams({ ...(kind ? { kind } : {}), page: String(p) })}`;

  return (
    <Container size="sm" className="space-y-6 py-10 lg:py-16">
      {header}
      {subscribe}
      <PostComposer creatorId={creator.id} canModerate={membership.canModerate} recipes={recipes} shareRecipeId={recipes.find((r) => r.slug === sp.share)?.id} />
      <FilterPills label={t("comm.kindLabel")} items={[{ href: base, label: t("comm.all"), active: !kind }, ...KINDS.map((k) => ({ href: `${base}?kind=${k}`, label: t(`comm.kind.${k}`), active: kind === k }))]} />
      {items.length === 0 ? <p className="py-8 text-amber-600">{t("comm.empty")}</p> : items.map((p) => <PostCard key={p.id} post={p} t={t} locale={locale} />)}
      <Pager page={page} hasMore={hasMore} href={href} t={t} />
    </Container>
  );
}
