import { CreatorTile } from "@/components/community/CreatorTile";
import { SectionHeading } from "@/components/home/sections";
import { Container } from "@/components/ui/Container";
import { SiteShell } from "@/components/layout/SiteShell";
import { SearchBar } from "@/components/home/SearchBar";
import { CategoryRail, ContinueCooking, HowItCooks, LatestRecipes, LeadRecipe } from "@/components/home/sections";
import { getT } from "@/i18n/server";
import type { TFunction } from "@/i18n/core";
import { getCurrentUser } from "@/server/auth";
import { listCreatorShowcase, listPublishedRecipes } from "@/server/recipes";
import { getActiveCooking, getSavedRecipeIds } from "@/server/user-data";

export const dynamic = "force-dynamic";

function greeting(t: TFunction): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Tashkent" }).format(new Date()));
  if (hour >= 5 && hour < 11) return t("home.greeting.morning");
  if (hour >= 11 && hour < 17) return t("home.greeting.day");
  if (hour >= 17 && hour < 23) return t("home.greeting.evening");
  return t("home.greeting.night");
}

export default async function HomePage() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  const [recipes, creators, savedList, activeCooking] = await Promise.all([
    listPublishedRecipes(),
    listCreatorShowcase(),
    user ? getSavedRecipeIds(user.id) : [],
    user ? getActiveCooking(user.id) : null,
  ]);
  const savedIds = new Set(savedList);

  // The cover story should be cookable right away, so prefer a free recipe.
  const lead = recipes.find((r) => !r.isPremium) ?? recipes[0];
  const rest = recipes.filter((r) => r.id !== lead?.id);

  return (
    <SiteShell>
      <Container size="xl" className="grid grid-cols-1 gap-10 pb-16 pt-8 lg:grid-cols-[5fr_6fr] lg:gap-14 lg:pb-24 lg:pt-12">
        <div className="flex min-w-0 flex-col justify-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
            {user ? `${greeting(t)}, ${user.name.split(" ")[0]}` : t("home.eyebrow")}
          </p>
          <h1 className="mt-4 text-[2.75rem] font-medium leading-[1.04] text-amber-950 sm:text-6xl lg:text-[4.25rem]">
            {t("home.titleLead")} <em className="font-normal italic text-amber-700">{t("home.titleEm")}</em>
          </h1>
          {!user && (
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-amber-900">
              {t("home.intro")}
            </p>
          )}
          <div className="mt-8 max-w-xl">
            <SearchBar />
          </div>
          <div className="mt-5">
            <CategoryRail />
          </div>
          {activeCooking && (
            <div className="mt-8 max-w-xl">
              <ContinueCooking {...activeCooking} />
            </div>
          )}
        </div>
        {lead && <LeadRecipe recipe={lead} isLoggedIn={!!user} saved={savedIds.has(lead.id)} />}
      </Container>

      {creators.some((c) => c.recipeCount > 0) && (
        <Container size="xl" className="border-t border-amber-200 py-16 lg:py-24">
          <SectionHeading id="creators-heading" title={t("home.creators")} note={t("home.creatorsNote")} href="/community" linkLabel={t("nav.community")} />
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {creators.filter((c) => c.recipeCount > 0).slice(0, 6).map((c) => (
              <CreatorTile key={c.id} href={`/creators/${c.slug}`} name={c.name} bio={c.bio} avatarUrl={c.avatarUrl} price={c.subscriptionPrice} facts={`${c.recipeCount} ${t("recipes.countNoun", { count: c.recipeCount })}`} />
            ))}
          </div>
        </Container>
      )}

      {rest.length > 0 && (
        <Container size="xl" className="border-t border-amber-200 py-16 lg:py-24">
          <LatestRecipes recipes={rest.slice(0, 6)} isLoggedIn={!!user} savedIds={savedIds} />
        </Container>
      )}

      {!user && <HowItCooks />}

    </SiteShell>
  );
}
