import type { RecipeRecord } from '@shared/nutrition';

export const RECIPE_FAVORITE_EVENT = 'evolyn:nutrition-recipe-favorite';

export type RecipeScope = 'all' | 'favorites' | 'mine';
export type RecipeMealFilter = 'all' | 'cafe' | 'almoco' | 'lanches' | 'outro';
export type RecipeQuickFilter = 'ate10' | 'ate20' | 'sem_fogao' | 'vegetariana';

export interface RecipeFilterState {
  scope: RecipeScope;
  meal: RecipeMealFilter;
  quick: ReadonlySet<RecipeQuickFilter>;
}

export function recipeMatchesFilters(recipe: RecipeRecord, filters: RecipeFilterState): boolean {
  if (filters.scope === 'favorites' && !recipe.favorited) return false;
  if (filters.scope === 'mine' && recipe.source !== 'user') return false;

  const matchesMeal = filters.meal === 'all'
    || (filters.meal === 'cafe' && recipe.meal_types.includes('breakfast'))
    || (filters.meal === 'almoco' && (recipe.meal_types.includes('lunch') || recipe.meal_types.includes('dinner')))
    || (filters.meal === 'lanches' && (recipe.meal_types.includes('snack') || recipe.meal_types.includes('supper')))
    || (filters.meal === 'outro' && recipe.meal_types.includes('other'));
  if (!matchesMeal) return false;

  for (const filter of filters.quick) {
    if (filter === 'ate10' && (recipe.prep_minutes == null || recipe.prep_minutes > 10)) return false;
    if (filter === 'ate20' && (recipe.prep_minutes == null || recipe.prep_minutes > 20)) return false;
    if (filter === 'sem_fogao' && !recipe.tags.some((tag) => tag === 'sem_cozimento' || tag === 'sem_fogao')) return false;
    if (filter === 'vegetariana' && !recipe.tags.some((tag) => tag === 'vegetariano' || tag === 'vegano')) return false;
  }
  return true;
}

export function toggleRecipeQuickFilter(
  current: ReadonlySet<RecipeQuickFilter>,
  filter: RecipeQuickFilter,
): Set<RecipeQuickFilter> {
  const next = new Set(current);
  if (next.has(filter)) next.delete(filter);
  else next.add(filter);
  return next;
}
