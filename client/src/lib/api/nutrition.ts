import { fetchJson } from './client';
import { ApiError } from '@/lib/api-errors';
import { enqueueOutbox } from '@/offline/outbox';
import { emitPetEvent } from '@/lib/pet-store';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import type {
  DayNutritionSummary,
  FoodLogRecord,
  FoodRecord,
  MealPlanSuggestion,
  MealSlotProgress,
  MealType,
  NutritionProfile,
  NutritionRecommendation,
  ParsedNutritionPlan,
  RecipeRecord,
  WeightLogRecord,
} from '@shared/nutrition';
import type { IUserDocument } from '@/types';

export function getNutritionProfile(): Promise<NutritionProfile | null> {
  return fetchJson('/nutrition/profile');
}

export function upsertNutritionProfile(
  body: Record<string, unknown>,
): Promise<NutritionProfile> {
  return fetchJson('/nutrition/profile', { method: 'PUT', body: JSON.stringify(body) });
}

export function searchFoods(query: string): Promise<FoodRecord[]> {
  return fetchJson(`/nutrition/foods?q=${encodeURIComponent(query)}`);
}

export function listRecentFoods(): Promise<FoodRecord[]> {
  return fetchJson('/nutrition/foods?mode=recent');
}

export function listFavoriteFoods(): Promise<FoodRecord[]> {
  return fetchJson('/nutrition/foods?mode=favorites');
}

export function listFrequentFoods(mealType: MealType): Promise<FoodRecord[]> {
  return fetchJson(
    `/nutrition/foods?mode=frequent&meal_type=${encodeURIComponent(mealType)}`,
  );
}

export function createUserFood(body: Record<string, unknown>): Promise<FoodRecord> {
  return fetchJson('/nutrition/foods', { method: 'POST', body: JSON.stringify(body) });
}

export function setFoodFavorite(id: string, favorite: boolean): Promise<{ ok: boolean }> {
  return fetchJson(`/nutrition/foods/${id}/favorite`, {
    method: 'POST',
    body: JSON.stringify({ favorite }),
  });
}

export type NutritionMealRewardStatus = {
  day_key: string;
  planned_slots: MealType[];
  slots: MealSlotProgress[];
  completed_count: number;
  skipped_count: number;
  total_slots: number;
  complete: boolean;
  claimed: boolean;
  claimed_at: string | null;
  leaves: number;
  reward?: import('@shared/economy/daily-gift').DailyGiftRewardPayload | null;
};

export function claimNutritionMealReward(): Promise<{
  already_claimed: boolean;
  leaves: number;
  reward: import('@shared/economy/daily-gift').DailyGiftRewardPayload;
  status: NutritionMealRewardStatus;
  user: IUserDocument;
  level_up?: { level_anterior: number; level_novo: number } | null;
}> {
  return fetchJson('/nutrition/meal-reward/claim', { method: 'POST', body: '{}' });
}


export function getNutritionDay(day?: string): Promise<
  DayNutritionSummary & {
    suggestions: NutritionRecommendation[];
    recommended_plan?: MealPlanSuggestion[];
    planned_slots?: MealType[];
    skipped_meals?: MealType[];
    meal_reward?: NutritionMealRewardStatus | null;
  }
> {
  const suffix = day ? `?day=${encodeURIComponent(day)}` : '';
  return fetchJson(`/nutrition/day${suffix}`);
}

export function createFoodLog(body: {
  food_id: string;
  meal_type: MealType;
  quantity?: number;
  grams?: number;
  day_key?: string;
  note?: string;
}): Promise<FoodLogRecord> {
  return fetchJson('/nutrition/logs', { method: 'POST', body: JSON.stringify(body) });
}

export function createFoodLogsBatch(body: {
  items: Array<{ food_id: string; quantity?: number; grams?: number }>;
  meal_type: MealType;
  day_key?: string;
  idempotency_key?: string;
}): Promise<{ logs: FoodLogRecord[]; idempotency_key?: string }> {
  const idempotency_key =
    body.idempotency_key ??
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `nutrition-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  return fetchJson('/nutrition/logs/batch', {
    method: 'POST',
    body: JSON.stringify({ ...body, idempotency_key }),
  });
}

export function updateFoodLog(
  id: string,
  body: Record<string, unknown>,
): Promise<FoodLogRecord> {
  return fetchJson(`/nutrition/logs/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export function deleteFoodLog(id: string): Promise<{ ok: boolean }> {
  return fetchJson(`/nutrition/logs/${id}`, { method: 'DELETE' });
}

export function clearMealLogs(body: {
  meal_type: MealType;
  day_key?: string;
}): Promise<{ ok: boolean; removed: number }> {
  return fetchJson('/nutrition/logs/clear-meal', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getFoodComponents(foodId: string): Promise<{
  composite: boolean;
  parent: FoodRecord;
  components: Array<{ food: FoodRecord; quantity: number }>;
}> {
  return fetchJson(`/nutrition/foods/${encodeURIComponent(foodId)}/components`);
}

/** Refeição registrada hoje: o pet comemora junto. */
function celebrateMeal<T>(dayKey: string | undefined, result: T): T {
  if (!dayKey || dayKey === getTodaySaoPaulo()) emitPetEvent('celebrate');
  return result;
}

export function repeatMeal(body: {
  from_day: string;
  to_day?: string;
  meal_type: MealType;
  idempotency_key: string;
}): Promise<FoodLogRecord[]> {
  return fetchJson<FoodLogRecord[]>('/nutrition/logs/repeat-meal', {
    method: 'POST',
    body: JSON.stringify(body),
  }).then((logs) => celebrateMeal(body.to_day, logs));
}

export function getWeightLogs(days: number | 'all' = 30): Promise<{
  from: string;
  to: string;
  logs: WeightLogRecord[];
  latest: WeightLogRecord | null;
}> {
  return fetchJson(`/nutrition/weight?days=${days}`);
}

export function getNutritionStats(days = 30): Promise<{
  from: string;
  to: string;
  days: number;
  days_with_logs: number;
  avg_calories: number | null;
  avg_protein_g: number | null;
  meals_logged: number;
  meals_planned: number | null;
  consistency_pct: number | null;
}> {
  return fetchJson(`/nutrition/stats?days=${days}`);
}

export function saveWeightLog(body: {
  weight_kg: number;
  day_key?: string;
  note?: string;
}): Promise<WeightLogRecord> {
  return fetchJson('/nutrition/weight', { method: 'POST', body: JSON.stringify(body) });
}

export function listRecipes(params?: {
  q?: string;
  meal_type?: MealType;
  tag?: string;
  source?: 'global' | 'user' | 'all';
  favorites?: boolean;
}): Promise<RecipeRecord[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set('q', params.q);
  if (params?.meal_type) search.set('meal_type', params.meal_type);
  if (params?.tag) search.set('tag', params.tag);
  if (params?.source) search.set('source', params.source);
  if (params?.favorites) search.set('favorites', '1');
  const qs = search.toString();
  return fetchJson(`/nutrition/recipes${qs ? `?${qs}` : ''}`);
}

export function getRecipe(id: string, options?: { signal?: AbortSignal }): Promise<RecipeRecord> {
  return fetchJson(`/nutrition/recipes/${id}`, options);
}

export function createUserRecipe(body: Record<string, unknown>): Promise<RecipeRecord> {
  return fetchJson('/nutrition/recipes', { method: 'POST', body: JSON.stringify(body) });
}

export function updateUserRecipe(
  id: string,
  body: Record<string, unknown>,
): Promise<RecipeRecord> {
  return fetchJson(`/nutrition/recipes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function archiveUserRecipe(id: string): Promise<{ ok: boolean }> {
  return fetchJson(`/nutrition/recipes/${id}`, { method: 'DELETE' });
}

export function setRecipeFavorite(
  id: string,
  favorite: boolean,
): Promise<{ ok: boolean; favorite: boolean }> {
  return fetchJson(`/nutrition/recipes/${id}/favorite`, {
    method: 'POST',
    body: JSON.stringify({ favorite }),
  });
}

export function logRecipeAsMeal(
  id: string,
  body: {
    meal_type: MealType;
    day_key?: string;
    servings?: number;
    eaten_at?: string;
    note?: string;
  },
): Promise<FoodLogRecord[]> {
  return fetchJson<FoodLogRecord[]>(`/nutrition/recipes/${id}/log`, {
    method: 'POST',
    body: JSON.stringify(body),
  }).then((logs) => celebrateMeal(body.day_key, logs));
}

export function skipNutritionMeal(body: {
  meal_type: MealType;
  day_key?: string;
}): Promise<{ ok: boolean; meal_type: MealType; day_key: string; status: 'skipped' }> {
  return fetchJson('/nutrition/meal-states/skip', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function undoSkipNutritionMeal(body: {
  meal_type: MealType;
  day_key?: string;
}): Promise<{ ok: boolean; meal_type: MealType; day_key: string }> {
  return fetchJson('/nutrition/meal-states/skip', {
    method: 'DELETE',
    body: JSON.stringify(body),
  });
}

export function parseNutritionPlanImport(body: {
  text?: string;
  pdf_base64?: string;
}): Promise<ParsedNutritionPlan> {
  return fetchJson('/nutrition/import/parse', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function pinRecommendedFood(body: {
  meal_type: MealType;
  food_name: string;
  pin?: boolean;
}): Promise<NutritionProfile> {
  return fetchJson('/nutrition/recommended/pin', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function swapRecommendedMeal(body: { meal_type: MealType }): Promise<NutritionProfile> {
  return fetchJson('/nutrition/recommended/swap', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Registra uma refeição mesmo sem internet: se a rede falhar, o lote entra na fila offline
 * com a mesma chave de idempotência e é enviado quando a conexão voltar.
 */
export async function logMealBatch(body: {
  items: Array<{ food_id: string; quantity?: number; grams?: number }>;
  meal_type: MealType;
  day_key?: string;
}): Promise<{ queued: boolean; logs: FoodLogRecord[] }> {
  const idempotency_key =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `nutrition-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    const result = await createFoodLogsBatch({ ...body, idempotency_key });
    return celebrateMeal(body.day_key, { queued: false, logs: result.logs });
  } catch (error) {
    if (!(error instanceof ApiError) || (error.code !== 'NETWORK' && error.code !== 'TIMEOUT')) throw error;
    await enqueueOutbox({
      id: `food:${idempotency_key}`,
      kind: NUTRITION_OUTBOX_KIND,
      method: 'POST',
      path: '/nutrition/logs/batch',
      body: { ...body, idempotency_key },
    });
    return celebrateMeal(body.day_key, { queued: true, logs: [] });
  }
}

export const NUTRITION_OUTBOX_KIND = 'nutrition.batch';