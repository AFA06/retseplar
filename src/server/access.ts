import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasActiveSubscription } from "@/server/subscriptions";

/** Has this person bought the recipe itself? A purchase lasts for good, whatever happens to a membership. */
async function hasPurchased(userId: string, recipeId: string): Promise<boolean> {
  const [purchase] = await db
    .select({ id: schema.purchases.id })
    .from(schema.purchases)
    .where(and(eq(schema.purchases.userId, userId), eq(schema.purchases.recipeId, recipeId), eq(schema.purchases.status, "paid")))
    .limit(1);
  return !!purchase;
}

/** Has this person paid for the recipe, by buying it or through a running membership of its creator? The one place this is decided. */
export async function hasPaidAccess(userId: string, recipeId: string, creatorId: string): Promise<boolean> {
  const [bought, member] = await Promise.all([hasPurchased(userId, recipeId), hasActiveSubscription(userId, creatorId)]);
  return bought || member;
}

/** Can this person read every step of the recipe? Its own creator, an admin, or someone who paid. */
export async function hasFullAccess(user: { id: string; role: string } | null, recipe: { id: string; isPremium: boolean }, ownCreatorId: string | null, recipeCreatorId: string): Promise<boolean> {
  if (!recipe.isPremium) return true;
  if (!user) return false;
  if (user.role === "admin" || ownCreatorId === recipeCreatorId) return true;
  return hasPaidAccess(user.id, recipe.id, recipeCreatorId);
}
