import type { Metadata } from "next";
import { CommunityRow, FamilyRules, SideCard, SortTabs } from "@/components/community/CommunityBits";
import { CreatorTile } from "@/components/community/CreatorTile";
import { FilterPills, Pager } from "@/components/community/Filters";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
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

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ creator?: string; sort?: string; page?: string }> }) {
  const [sp, user, t, locale, creators] = await Promise.all([searchParams, getCurrentUser(), getT(), getLocale(), listCreators()]);
  const [subscriptions, own] = await Promise.all([user ? listMySubscriptions(user.id) : [], user ? getCreatorForUser(user.id) : null]);

  // Only communities this person may enter feed the page; the filter can narrow that set, never widen it.
  const joinedIds = new Set([...subscriptions.map((s) => s.creatorId), ...(own ? [own.id] : [])]);
  const joined = creators.filter((c) => joinedIds.has(c.id));
  const chosen = joined.find((c) => c.slug === sp.creator) ?? null;
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const sort = sp.sort === "top" ? "top" : "new";
  // Every creator's community is listed, also before they have set a price: people should find it and look in.
  const others = creators.filter((c) => !joinedIds.has(c.id)).sort((a, b) => Number(!!b.subscriptionPrice) - Number(!!a.subscriptionPrice));
  const ids = creators.map((c) => c.id);
  const [feed, members, posts] = await Promise.all([
    user ? listPosts(user.id, { creatorIds: chosen ? [chosen.id] : joined.map((c) => c.id), sort, page }) : { items: [], hasMore: false },
    countMembers(ids),
    countPosts(ids),
  ]);
  const facts = (id: string) => `${t("comm.members", { count: members.get(id) ?? 0 })} · ${t("comm.posts", { count: posts.get(id) ?? 0 })}`;
  const href = (over: { creator?: string | null; sort?: string; page?: number }) => {
    const q = new URLSearchParams();
    const creator = over.creator === undefined ? chosen?.slug : over.creator;
    if (creator) q.set("creator", creator);
    if ((over.sort ?? sort) === "top") q.set("sort", "top");
    if (over.page && over.page > 1) q.set("page", String(over.page));
    return `/community${q.size ? `?${q}` : ""}`;
  };
  const discover = others.length > 0 && (
    <section aria-labelledby="discover" className="space-y-5">
      <h2 id="discover" className="text-2xl font-medium text-amber-950 sm:text-3xl">{t("comm.discover")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {others.map((c) => <CreatorTile key={c.id} href={`/community/${c.slug}`} name={c.name} bio={c.bio} avatarUrl={c.avatarUrl} price={c.subscriptionPrice} facts={facts(c.id)} action={t(c.subscriptionPrice ? "comm.join" : "comm.look")} />)}
      </div>
    </section>
  );

  return (
    <Container size="lg" className="space-y-8 py-8 lg:py-12">
      <header>
        <h1 className="text-4xl font-medium leading-tight text-amber-950 sm:text-5xl">{t("nav.community")}</h1>
        <p className="mt-2 max-w-2xl text-amber-900 sm:text-lg">{t("comm.intro")}</p>
      </header>

      {!user || joined.length === 0 ? (
        discover || <p className="text-amber-600">{t("comm.noneToJoin")}</p>
      ) : (
        <>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
            <section aria-label={t("comm.latest")} className="min-w-0 space-y-4">
              <PostComposer key={chosen?.id ?? "all"} communities={chosen ? [chosen] : joined} me={{ name: user.name, avatarUrl: own?.avatarUrl }} canModerate={false} recipes={[]} />
              <div className="flex flex-wrap items-center gap-3">
                <SortTabs sort={sort} href={(s) => href({ sort: s })} t={t} />
                {joined.length > 1 && <FilterPills label={t("comm.byCreator")} items={[{ href: href({ creator: null }), label: t("comm.all"), active: !chosen }, ...joined.map((c) => ({ href: href({ creator: c.slug }), label: c.name, active: chosen?.id === c.id }))]} />}
              </div>
              {feed.items.length === 0 ? <p className="py-8 text-amber-600">{t("comm.empty")}</p> : feed.items.map((p) => <PostCard key={p.id} post={p} t={t} locale={locale} showCreator />)}
              <Pager page={page} hasMore={feed.hasMore} href={(p) => href({ page: p })} t={t} />
            </section>
            {/* On a phone the person's own communities come first, above the feed. */}
            <aside className="space-y-4 max-lg:order-first lg:sticky lg:top-20">
              <SideCard title={t("comm.mine")}>
                {joined.map((c) => <CommunityRow key={c.id} href={`/community/${c.slug}`} name={c.name} avatarUrl={c.avatarUrl} facts={facts(c.id)} badge={own?.id === c.id ? t("comm.yours") : undefined} />)}
              </SideCard>
              <div className="max-lg:hidden"><FamilyRules t={t} /></div>
            </aside>
          </div>
          {discover}
        </>
      )}
    </Container>
  );
}
