import type { MealType, RecipeRecord } from './types.js';

export type RecipeSuggestionContext = {
  /** Prioriza receitas que incluem este tipo de refeição. */
  meal_type?: MealType | null;
  /** Preferência por receitas rápidas (minutos). */
  max_prep_minutes?: number | null;
  /** Seed estável (ex.: day_key) para variar a sugestão ao longo do tempo. */
  seed?: string | null;
  /** Preferir receitas verificadas quando houver opções. */
  prefer_verified?: boolean;
  /** Recipe listings do not include verifiable ingredient restrictions. */
  has_unverified_food_restrictions?: boolean;
};

function stableIndex(seed: string, length: number): number {
  if (length <= 0) return 0;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

function inferMealTypeFromHour(hour: number): MealType {
  if (hour < 10) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 18) return 'snack';
  if (hour < 21) return 'dinner';
  return 'supper';
}

/** Escolhe uma receita global/usuário adequada ao contexto — nunca usa recipes[0] cegamente. */
export function pickRecipeSuggestions(
  recipes: RecipeRecord[],
  context: RecipeSuggestionContext = {},
): RecipeRecord[] {
  if (context.has_unverified_food_restrictions) return [];
  const active = recipes.filter((row) => !row.archived_at);
  if (active.length === 0) return [];

  let pool = [...active];

  const mealType =
    context.meal_type ??
    inferMealTypeFromHour(new Date().getHours());
  const byMeal = pool.filter((row) => row.meal_types.includes(mealType));
  if (byMeal.length > 0) pool = byMeal;

  const maxPrep = context.max_prep_minutes ?? 15;
  if (maxPrep != null && Number.isFinite(maxPrep)) {
    const quick = pool.filter(
      (row) => row.prep_minutes == null || row.prep_minutes <= maxPrep,
    );
    if (quick.length > 0) pool = quick;
  }

  if (context.prefer_verified) {
    const verified = pool.filter((row) => row.verified);
    if (verified.length > 0) pool = verified;
  }

  pool.sort((a, b) => {
    const prepA = a.prep_minutes ?? 999;
    const prepB = b.prep_minutes ?? 999;
    if (prepA !== prepB) return prepA - prepB;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const start = context.seed?.trim() ? stableIndex(context.seed.trim(), pool.length) : 0;
  return Array.from({ length: Math.min(3, pool.length) }, (_, index) => pool[(start + index) % pool.length]!);
}

export function pickRecipeSuggestion(
  recipes: RecipeRecord[],
  context: RecipeSuggestionContext = {},
): RecipeRecord | null {
  return pickRecipeSuggestions(recipes, context)[0] ?? null;
}
