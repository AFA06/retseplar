import type { Metadata } from "next";
import { CreatorTile } from "@/components/community/CreatorTile";
import { FilterPills, Pager } from "@/components/community/Filters";
import { PostCard } from "@/components/community/PostCard";
import { Container } from "@/components/ui/Container";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/server/auth";
import { countPosts, listPosts } from "@/server/community";
import { getCreatorForUser } from "@/server/creator";
import { listCreators } from "@/server/recipes";
import { countMembers, listMySubscriptions } from "@/server/subscriptions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.community"), description: t("comm.intro"), alternates: { canonical: "/community" } };
}
export const dynamic = "force-dynamic";

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ creator?: string; page?: string }> }) {
  const [sp, user, t, locale, creators] = await Promise.all([searchParams, getCurrentUser(), getT(), getLocale(), listCreators()]);
  const [subscriptions, own] = await Promise.all([user ? listMySubscriptions(user.id) : [], user ? getCreatorForUser(user.id) : null]);

  // Only communities this person may enter feed the page; the filter can narrow that set, never widen it.
  const joinedIds = new Set([...subscriptions.map((s) => s.creatorId), ...(own ? [own.id] : [])]);
  const joined = creators.filter((c) => joinedIds.has(c.id));
  const chosen = joined.find((c) => c.slug === sp.creator) ?? null;
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const others = creators.filter((c) => !joinedIds.has(c.id) && c.subscriptionPrice);
  const ids = [...joined, ...others].map((c) => c.id);
  const [feed, members, posts] = await Promise.all([
    user ? listPosts(user.id, { creatorIds: chosen ? [chosen.id] : joined.map((c) => c.id), page }) : { items: [], hasMore: false },
    countMembers(ids),
    countPosts(ids),
  ]);
  const facts = (id: string) => `${t("comm.members", { count: members.get(id) ?? 0 })} · ${t("comm.posts", { count: posts.get(id) ?? 0 })}`;
  const href = (p: number) => `/community?${new URLSearchParams({ ...(chosen ? { creator: chosen.slug } : {}), page: String(p) })}`;

  return (
    <Container size="lg" className="space-y-14 py-10 lg:py-16">
      <header>
        <h1 className="text-[2.6rem] font-medium leading-[1.04] text-amber-950 sm:text-6xl">{t("nav.community")}</h1>
        <p className="mt-4 max-w-2xl text-lg text-amber-900">{t("comm.intro")}</p>
      </header>

      {joined.length > 0 && (
        <section aria-labelledby="joined" className="space-y-5">
          <h2 id="joined" className="text-3xl font-medium text-amber-950">{t("comm.mine")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {joined.map((c) => <CreatorTile key={c.id} href={`/community/${c.slug}`} name={c.name} bio={c.bio} avatarUrl={c.avatarUrl} facts={facts(c.id)} badge={t(own?.id === c.id ? "comm.yours" : "comm.joined")} />)}
          </div>
        </section>
      )}

      {joined.length > 0 && (
        <section aria-labelledby="feed" className="max-w-3xl space-y-5">
          <h2 id="feed" className="text-3xl font-medium text-amber-950">{t("comm.latest")}</h2>
          {joined.length > 1 && <FilterPills label={t("comm.byCreator")} items={[{ href: "/community", label: t("comm.all"), active: !chosen }, ...joined.map((c) => ({ href: `/community?creator=${c.slug}`, label: c.name, active: chosen?.id === c.id }))]} />}
          {feed.items.length === 0 ? <p className="text-amber-600">{t("comm.empty")}</p> : feed.items.map((p) => <PostCard key={p.id} post={p} t={t} locale={locale} showCreator />)}
          <Pager page={page} hasMore={feed.hasMore} href={href} t={t} />
        </section>
      )}

      <section aria-labelledby="discover" className="space-y-5">
        <h2 id="discover" className="text-3xl font-medium text-amber-950">{t("comm.discover")}</h2>
        {others.length === 0 ? <p className="text-amber-600">{t("comm.noneToJoin")}</p> : (
          <div className="grid gap-4 md:grid-cols-2">
            {others.map((c) => <CreatorTile key={c.id} href={`/community/${c.slug}`} name={c.name} bio={c.bio} avatarUrl={c.avatarUrl} price={c.subscriptionPrice} facts={facts(c.id)} />)}
          </div>
        )}
      </section>
    </Container>
  );
}
