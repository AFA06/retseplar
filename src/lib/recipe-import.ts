import { z } from "zod";
import type { EditorInitial } from "@/components/dashboard/RecipeEditor";
import { CATEGORY_KEYS } from "@/lib/categories";
import { parseVideoUrl } from "@/lib/video";

/**
 * A recipe read from a video by AI, on its way into the recipe editor. Nothing here saves or publishes: the
 * result only fills the form. What the video does not say stays empty and is listed for the creator to check.
 */

/** The 11-character id of a YouTube link, or null for anything else. */
export function youtubeId(url: string): string | null {
  const video = parseVideoUrl(url);
  return video?.kind === "youtube" ? (/\/embed\/([\w-]{11})/.exec(video.embedUrl)?.[1] ?? null) : null;
}

const orNull = (type: string, description?: string) => ({ type: [type, "null"], ...(description ? { description } : {}) });

/** What the model must answer with (JSON Schema). Anything it may not know can be null. */
export const IMPORT_JSON_SCHEMA = {
  type: "object",
  properties: {
    isRecipe: { type: "boolean", description: "false when the video does not show how to cook something" },
    title: orNull("string"),
    description: orNull("string", "One or two sentences about the dish, from the video only"),
    servings: orNull("integer"),
    prepMinutes: orNull("integer"),
    cookMinutes: orNull("integer"),
    difficulty: { type: ["string", "null"], enum: ["easy", "medium", "hard", null] },
    category: { type: ["string", "null"], enum: [...CATEGORY_KEYS, null] },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, quantity: orNull("string", "Number only, or words such as 'to taste'; null when not stated or shown"), unit: orNull("string") },
        required: ["name", "quantity", "unit"],
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "2 to 6 words" },
          instruction: { type: "string" },
          timerMinutes: orNull("integer", "Waiting or cooking time of this step"),
          temperatureCelsius: orNull("integer"),
          startSeconds: orNull("integer", "Where this step begins in the video"),
          ingredientNumbers: { type: "array", items: { type: "integer" }, description: "1-based positions in the ingredients list" },
        },
        required: ["title", "instruction", "timerMinutes", "temperatureCelsius", "startSeconds", "ingredientNumbers"],
      },
    },
    uncertain: { type: "array", items: { type: "string" }, description: "Short notes on anything unclear, guessed at or contradictory" },
  },
  required: ["isRecipe", "title", "description", "servings", "prepMinutes", "cookMinutes", "difficulty", "category", "ingredients", "steps", "uncertain"],
} as const;

const text = (max: number) => z.string().nullish().transform((v) => (v ?? "").trim().slice(0, max));
/** A whole number inside the editor's limits; anything else counts as unknown. */
const whole = (min: number, limit: number) => z.number().nullish().transform((v) => (v != null && Math.round(v) >= min && Math.round(v) <= limit ? Math.round(v) : null));

const answerSchema = z.object({
  isRecipe: z.boolean(),
  title: text(120),
  description: text(600),
  servings: whole(1, 100),
  prepMinutes: whole(0, 2880),
  cookMinutes: whole(0, 2880),
  difficulty: z.enum(["easy", "medium", "hard"]).nullish().catch(null),
  category: z.enum(CATEGORY_KEYS).nullish().catch(null),
  ingredients: z.array(z.object({ name: text(120), quantity: text(30), unit: text(30) })),
  steps: z.array(
    z.object({
      title: text(120),
      instruction: text(2000),
      timerMinutes: whole(1, 1440),
      temperatureCelsius: whole(1, 500),
      startSeconds: whole(0, 86_400),
      ingredientNumbers: z.array(z.number()).nullish().transform((v) => v ?? []),
    }),
  ),
  uncertain: z.array(z.string()).nullish().transform((v) => (v ?? []).map((x) => x.trim().slice(0, 300)).filter(Boolean).slice(0, 20)),
});

/** Something for the creator to check: a message key with its values, or the model's own words. */
export type ReviewNote = { key: string; vars?: Record<string, string | number> } | { text: string };

export interface ImportedRecipe {
  recipe: Omit<EditorInitial, "id" | "status">;
  review: ReviewNote[];
}

/** Turns the model's answer into the editor's form state, or null when there is no usable recipe in it. */
export function toImportedRecipe(answer: unknown, sourceUrl: string): ImportedRecipe | null {
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success || !parsed.data.isRecipe) return null;
  const a = parsed.data;
  // Positions are remapped, because an ingredient without a name is dropped.
  const position = new Map<number, number>();
  const ingredients = a.ingredients.slice(0, 60).filter((i, n) => i.name !== "" && position.set(n + 1, position.size + 1));
  const steps = a.steps.filter((s) => s.instruction !== "").slice(0, 60);
  if (ingredients.length === 0 || steps.length === 0) return null;

  const review: ReviewNote[] = [];
  if (a.servings === null) review.push({ key: "imp.check.servings" });
  if (a.prepMinutes === null || a.cookMinutes === null) review.push({ key: "imp.check.times" });
  if (!a.difficulty || !a.category) review.push({ key: "imp.check.kind" });
  const noAmount = ingredients.filter((i) => i.quantity === "").map((i) => i.name);
  if (noAmount.length > 0) review.push({ key: "imp.check.amounts", vars: { list: noAmount.join(", ") } });
  review.push(...a.uncertain.map((note) => ({ text: note })));

  const video = youtubeId(sourceUrl);
  const num = (n: number | null) => (n === null ? "" : String(n));
  return {
    review,
    recipe: {
      title: a.title,
      description: a.description,
      coverUrl: "",
      galleryUrls: [],
      videoUrl: video ? `https://www.youtube.com/watch?v=${video}` : "",
      secretNotes: "",
      servings: num(a.servings),
      prepTimeMinutes: num(a.prepMinutes),
      cookTimeMinutes: num(a.cookMinutes),
      difficulty: a.difficulty ?? "medium",
      category: a.category ?? "main",
      calories: "",
      proteinGrams: "",
      fatGrams: "",
      carbGrams: "",
      isPremium: false,
      priceAmount: "",
      tags: "",
      ingredients,
      steps: steps.map((s, n) => ({
        id: null,
        key: `import-${n}`,
        title: s.title,
        instruction: s.instruction,
        isFree: false,
        mediaUrl: "",
        // On a YouTube video each step opens at its own moment.
        videoUrl: video && s.startSeconds !== null ? `https://youtu.be/${video}?t=${s.startSeconds}` : "",
        timerMinutes: num(s.timerMinutes),
        temperatureCelsius: num(s.temperatureCelsius),
        tip: "",
        ingredientPositions: [...new Set(s.ingredientNumbers.map((x) => position.get(x)).filter((x) => x !== undefined))].sort((x, y) => x - y).join(", "),
      })),
    },
  };
}
