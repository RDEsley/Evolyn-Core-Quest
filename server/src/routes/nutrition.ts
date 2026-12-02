import { createHash } from 'node:crypto';
import { Router } from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import {
  FoodLogs,
  Foods,
  NutritionBatchIdempotency,
  NutritionDailyMealStates,
  NutritionProfiles,
  Recipes,
  WeightLogs,
} from '../repositories/nutrition-repository.js';
import {
  balanceSuggestions,
  buildRecommendedMealPlan,
  enrichMealPlanWithCatalog,
  estimateNutritionTargets,
  scaleMealPlanToTarget,
  FOOD_NAME_MAX,
  FOOD_NOTE_MAX,
  FOOD_SEARCH_LIMIT,
  MEAL_TYPE_LABELS,
  RECIPE_DESC_MAX,
  RECIPE_DIFFICULTIES,
  RECIPE_NAME_MAX,
  RECIPE_NOTE_MAX,
  RECIPE_SEARCH_LIMIT,
  resolvePlannedMealSlots,
  USER_FOODS_MAX,
  USER_RECIPES_MAX,
  validateFoodMacros,
  type MealType,
  type NutritionGoal,
  type NutritionPreferences,
  type NutritionTargetMode,
  type RecipeDifficulty,
  type RecipeItemInput,
} from '../../../shared/nutrition/index.js';
import {
  getHourSaoPaulo,
  getTodaySaoPaulo,
  addDaysSaoPaulo,
  isValidDayKey,
} from '../../../shared/utils/timezone.js';
import { User } from '../domain/User.js';
import { recordValidDailyAction } from '../services/active-day.js';
import { syncUserGamification } from '../services/gamification.js';
import {
  claimNutritionMealReward,
  getNutritionMealRewardStatus,
} from '../services/nutrition-meal-reward.js';
import { parseNutritionImport } from '../services/nutrition-plan-import.js';

export const nutritionRouter = Router();
nutritionRouter.use(requireAuth);

function readErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    return Number((error as { status?: number }).status) || 500;
  }
  return 500;
}

function isMealType(value: unknown): value is MealType {
  return typeof value === 'string' && value in MEAL_TYPE_LABELS;
}

function resolveDayKey(value: unknown): string {
  if (value == null || value === '') return getTodaySaoPaulo();
  if (!isValidDayKey(value)) {
    throw Object.assign(new Error('Data inválida. Use uma data real no formato AAAA-MM-DD.'), {
      status: 400,
    });
  }
  return value;
}

function optionalNonNegativeNumber(value: unknown, label: string): number | undefined {
  if (value == null || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    const error = new Error(`${label} deve ser maior que zero.`) as Error & { status?: number };
    error.status = 400;
    throw error;
  }
  return number;
}

/** Heurística SP para contextualizar sugestões do dia. */
function mealTypeFromHour(hour: number): MealType {
  if (hour < 10) return 'breakfast';
  if (hour < 14) return 'lunch';
  if (hour < 17) return 'snack';
  if (hour < 21) return 'dinner';
  return 'supper';
}

nutritionRouter.get('/profile', async (req: AuthRequest, res) => {
  try {
    const profile = await NutritionProfiles.getOrNull(req.userId!);
    res.json(profile);
  } catch (error) {
    console.error('GET /api/nutrition/profile error:', error);
    res.status(500).json({ error: 'Erro ao carregar perfil nutricional.' });
  }
});

nutritionRouter.put('/profile', async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const hasField = (field: string) => Object.prototype.hasOwnProperty.call(body, field);
    const validGoals = new Set<NutritionGoal>(['maintain', 'gain', 'lose', 'track']);
    const validTargetModes = new Set<NutritionTargetMode>(['none', 'manual', 'estimated']);
    const goal = (body.goal as NutritionGoal) ?? undefined;
    let target_mode = body.target_mode as NutritionTargetMode | undefined;
    if (goal !== undefined && !validGoals.has(goal)) {
      res.status(400).json({ error: 'Objetivo nutricional inválido.' });
      return;
    }
    if (target_mode !== undefined && !validTargetModes.has(target_mode)) {
      res.status(400).json({ error: 'Modo de meta inválido.' });
      return;
    }
    const readNullableNumber = (field: string, integer = false): number | null | undefined => {
      if (!hasField(field)) return undefined;
      if (body[field] === null || body[field] === '') return null;
      const value = Number(body[field]);
      return integer ? Math.round(value) : value;
    };
    let calorie_target = readNullableNumber('calorie_target', true);
    let protein_target_g = readNullableNumber('protein_target_g');
    let carbs_target_g = readNullableNumber('carbs_target_g');
    let fat_target_g = readNullableNumber('fat_target_g');
    let activity_factor = readNullableNumber('activity_factor');

    for (const [label, value] of [
      ['calorias', calorie_target],
      ['proteínas', protein_target_g],
      ['carboidratos', carbs_target_g],
      ['gorduras', fat_target_g],
    ] as const) {
      if (value != null && (!Number.isFinite(value) || value < 0)) {
        res.status(400).json({ error: `Meta de ${label} inválida.` });
        return;
      }
    }
    if (activity_factor != null && (!Number.isFinite(activity_factor) || activity_factor < 1.2 || activity_factor > 1.9)) {
      res.status(400).json({ error: 'Fator de atividade inválido.' });
      return;
    }

    if (target_mode === 'none') {
      calorie_target = null;
      protein_target_g = null;
      carbs_target_g = null;
      fat_target_g = null;
      activity_factor = null;
    }

    if (target_mode === 'estimated' || body.reestimate === true) {
      const existingProfile = goal == null ? await NutritionProfiles.getOrNull(req.userId!) : null;
      const estimateGoal = goal ?? existingProfile?.goal ?? 'maintain';
      const user = await User.findById(req.userId!);
      const estimated = estimateNutritionTargets({
        goal: estimateGoal,
        sexo: user?.simulacao_definicao?.sexo ?? null,
        idade: user?.idade ?? null,
        peso_kg: user?.peso_kg ?? null,
        altura_cm: user?.altura_cm ?? null,
        activity_factor,
      });
      if (!estimated) {
        res.status(400).json({
          error:
            'Não foi possível estimar a meta. Informe peso, altura, idade e sexo, ou use meta manual.',
          missing: ['peso', 'altura', 'idade', 'sexo'],
        });
        return;
      }
      target_mode = 'estimated';
      if (goal == null) body.goal = estimateGoal;
      calorie_target = estimated.calorie_target;
      protein_target_g = estimated.protein_target_g;
      carbs_target_g = estimated.carbs_target_g;
      fat_target_g = estimated.fat_target_g;
      activity_factor = estimated.activity_factor;
    }

    if (calorie_target != null && (calorie_target < 1000 || calorie_target > 6000)) {
      res.status(400).json({ error: 'Meta calórica fora do intervalo razoável.' });
      return;
    }

    const profile = await NutritionProfiles.upsert(req.userId!, {
      goal,
      target_mode,
      calorie_target,
      protein_target_g,
      carbs_target_g,
      fat_target_g,
      activity_factor,
      preferences: body.preferences as NutritionPreferences | undefined,
      setup_completed_at:
        body.setup_completed === true ? new Date().toISOString() : body.setup_completed_at,
    });
    res.json(profile);
  } catch (error) {
    console.error('PUT /api/nutrition/profile error:', error);
    res.status(500).json({ error: 'Erro ao salvar perfil nutricional.' });
  }
});

nutritionRouter.get('/foods', async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'search';
    if (mode === 'recent') {
      res.json(await Foods.recent(req.userId!));
      return;
    }
    if (mode === 'favorites') {
      res.json(await Foods.favorites(req.userId!));
      return;
    }
    if (mode === 'frequent') {
      if (!isMealType(req.query.meal_type)) {
        res.status(400).json({ error: 'Informe meal_type para alimentos frequentes.' });
        return;
      }
      res.json(await Foods.frequentForMeal(req.userId!, req.query.meal_type));
      return;
    }
    res.json(await Foods.search(req.userId!, q, FOOD_SEARCH_LIMIT));
  } catch (error) {
    console.error('GET /api/nutrition/foods error:', error);
    res.status(500).json({ error: 'Erro ao buscar alimentos.' });
  }
});

nutritionRouter.post('/foods', async (req: AuthRequest, res) => {
  try {
    const existing = await Foods.search(req.userId!, '', 500);
    const userCount = existing.filter((f) => f.source === 'user').length;
    if (userCount >= USER_FOODS_MAX) {
      res.status(400).json({ error: 'Limite de alimentos próprios atingido.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim().slice(0, FOOD_NAME_MAX);
    const validation = validateFoodMacros({
      name,
      calories: Number(req.body?.calories),
      protein_g: Number(req.body?.protein_g),
      carbs_g: Number(req.body?.carbs_g),
      fat_g: Number(req.body?.fat_g),
      fiber_g: req.body?.fiber_g != null ? Number(req.body.fiber_g) : null,
      serving_grams: req.body?.serving_grams != null ? Number(req.body.serving_grams) : null,
    });
    if (validation) {
      res.status(400).json({ error: validation });
      return;
    }
    const created = await Foods.createUserFood(req.userId!, {
      name,
      brand: req.body?.brand ? String(req.body.brand).slice(0, 60) : null,
      serving_description: String(req.body?.serving_description ?? 'porção').slice(0, 80),
      serving_grams: req.body?.serving_grams != null ? Number(req.body.serving_grams) : null,
      calories: Number(req.body.calories),
      protein_g: Number(req.body.protein_g),
      carbs_g: Number(req.body.carbs_g),
      fat_g: Number(req.body.fat_g),
      fiber_g: req.body?.fiber_g != null ? Number(req.body.fiber_g) : null,
      sodium_mg: req.body?.sodium_mg != null ? Number(req.body.sodium_mg) : null,
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/nutrition/foods error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao criar alimento.' });
  }
});

nutritionRouter.patch('/foods/:id', async (req: AuthRequest, res) => {
  try {
    const updated = await Foods.updateUserFood(req.userId!, String(req.params.id), {
      name: req.body?.name,
      brand: req.body?.brand,
      serving_description: req.body?.serving_description,
      serving_grams: req.body?.serving_grams,
      calories: req.body?.calories,
      protein_g: req.body?.protein_g,
      carbs_g: req.body?.carbs_g,
      fat_g: req.body?.fat_g,
      fiber_g: req.body?.fiber_g,
      sodium_mg: req.body?.sodium_mg,
    });
    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/nutrition/foods/:id error:', error);
    res.status(500).json({ error: 'Erro ao editar alimento.' });
  }
});

nutritionRouter.delete('/foods/:id', async (req: AuthRequest, res) => {
  try {
    await Foods.archiveUserFood(req.userId!, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/nutrition/foods/:id error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao arquivar alimento.' });
  }
});

nutritionRouter.get('/foods/:id/components', async (req: AuthRequest, res) => {
  try {
    const resolved = await Foods.resolveComponents(req.userId!, String(req.params.id));
    if (!resolved) {
      res.status(404).json({ error: 'Alimento não encontrado.' });
      return;
    }
    res.json(resolved);
  } catch (error) {
    console.error('GET /api/nutrition/foods/:id/components error:', error);
    res.status(500).json({ error: 'Erro ao carregar componentes.' });
  }
});

nutritionRouter.post('/foods/:id/favorite', async (req: AuthRequest, res) => {
  try {
    const favorite = req.body?.favorite !== false;
    await Foods.setFavorite(req.userId!, String(req.params.id), favorite);
    res.json({ ok: true, favorite });
  } catch (error) {
    console.error('POST /api/nutrition/foods/:id/favorite error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao atualizar favorito.' });
  }
});

nutritionRouter.get('/day', async (req: AuthRequest, res) => {
  try {
    const dayKey = resolveDayKey(req.query.day);
    const profile = await NutritionProfiles.getOrNull(req.userId!);
    const summary = await FoodLogs.daySummary(req.userId!, dayKey, profile);
    const remaining = {
      calories: (profile?.calorie_target ?? 0) - summary.totals.calories,
      protein_g: (profile?.protein_target_g ?? 0) - summary.totals.protein_g,
      carbs_g: (profile?.carbs_target_g ?? 0) - summary.totals.carbs_g,
      fat_g: (profile?.fat_target_g ?? 0) - summary.totals.fat_g,
    };
    const suggestionInput = {
      goal: profile?.goal ?? 'track',
      remaining,
      diet_style: profile?.preferences?.diet_style,
      vegetarian: profile?.preferences?.vegetarian,
      vegan: profile?.preferences?.vegan,
      lactose_free: profile?.preferences?.lactose_free,
      allergies: profile?.preferences?.allergies,
      avoid_foods: profile?.preferences?.avoid_foods,
      meal_type: mealTypeFromHour(getHourSaoPaulo()),
      userId: req.userId!,
      dayKey,
    };
    const suggestions = profile ? balanceSuggestions(suggestionInput) : [];
    const planned_slots = resolvePlannedMealSlots(profile?.preferences);
    const baseRecommendedPlan = profile
      ? buildRecommendedMealPlan({
          ...suggestionInput,
          planned_slots,
          pins: profile.preferences?.recommended_pins,
          swap_nonce: profile.preferences?.recommended_swap_nonce,
          imported_meal_plan: profile.preferences?.imported_meal_plan ?? null,
      })
      : [];
    const catalogFoods = baseRecommendedPlan.length > 0
      ? await Foods.visibleByNames(req.userId!, baseRecommendedPlan.flatMap((meal) => meal.foods.map((food) => food.name)))
      : [];
    const recommended_plan = scaleMealPlanToTarget(
      enrichMealPlanWithCatalog(baseRecommendedPlan, catalogFoods),
      profile?.calorie_target,
    );
    const skipped_meals = await NutritionDailyMealStates.listSkippedMealTypes(
      req.userId!,
      dayKey,
    );
    const meal_reward =
      dayKey === getTodaySaoPaulo()
        ? await getNutritionMealRewardStatus(req.userId!, dayKey)
        : null;
    res.json({
      ...summary,
      suggestions,
      recommended_plan,
      planned_slots,
      skipped_meals,
      meal_reward,
    });
  } catch (error) {
    console.error('GET /api/nutrition/day error:', error);
    res.status(500).json({ error: 'Erro ao carregar o dia.' });
  }
});

nutritionRouter.post('/logs', async (req: AuthRequest, res) => {
  try {
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const foodId = String(req.body?.food_id ?? '');
    const food = await Foods.getVisibleToUser(req.userId!, foodId);
    if (!food || food.archived_at) {
      res.status(404).json({ error: 'Alimento não encontrado.' });
      return;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    const created = await FoodLogs.create(req.userId!, {
      food,
      meal_type: req.body.meal_type,
      quantity: optionalNonNegativeNumber(req.body?.quantity, 'Quantidade'),
      grams: optionalNonNegativeNumber(req.body?.grams, 'Gramas'),
      day_key: dayKey,
      eaten_at: typeof req.body?.eaten_at === 'string' ? req.body.eaten_at : undefined,
      note:
        typeof req.body?.note === 'string' ? req.body.note.slice(0, FOOD_NOTE_MAX) : null,
    });
    // Sem XP por alimento — só Dia Ativo (dedupe por day_key em ActiveDays.record).
    await recordValidDailyAction(req.userId!, 'nutrition');
    void syncUserGamification(req.userId!).catch(() => undefined);
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/nutrition/logs error:', error);
    res.status(readErrorStatus(error)).json({ error: error instanceof Error ? error.message : 'Erro ao registrar alimento.' });
  }
});

nutritionRouter.post('/logs/batch', async (req: AuthRequest, res) => {
  try {
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({ error: 'Informe ao menos um alimento.' });
      return;
    }
    if (rawItems.length > 40) {
      res.status(400).json({ error: 'Limite de itens por lote.' });
      return;
    }
    const rawIdempotency = req.body?.idempotency_key;
    let idempotency_key: string | undefined;
    if (rawIdempotency != null && rawIdempotency !== '') {
      if (typeof rawIdempotency !== 'string' || rawIdempotency.length > 80) {
        res.status(400).json({ error: 'idempotency_key inválida (máx. 80 caracteres).' });
        return;
      }
      idempotency_key = rawIdempotency;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    const mealType = req.body.meal_type as MealType;

    const prepared: Array<{
      food: NonNullable<Awaited<ReturnType<typeof Foods.getVisibleToUser>>>;
      quantity?: number;
      grams?: number;
    }> = [];
    for (const row of rawItems) {
      const foodId = String(row?.food_id ?? '');
      const food = await Foods.getVisibleToUser(req.userId!, foodId);
      if (!food || food.archived_at) {
        res.status(404).json({ error: 'Alimento não encontrado.' });
        return;
      }
      prepared.push({
        food,
        quantity: optionalNonNegativeNumber(row?.quantity, 'Quantidade'),
        grams: optionalNonNegativeNumber(row?.grams, 'Gramas'),
      });
    }

    let requestHash: string | undefined;
    if (idempotency_key) {
      requestHash = createHash('sha256')
        .update(JSON.stringify({
          day_key: dayKey,
          meal_type: mealType,
          items: prepared.map(({ food, quantity, grams }) => ({
            food_id: food.id,
            quantity: quantity ?? null,
            grams: grams ?? null,
          })),
        }))
        .digest('hex');
      const reservation = await NutritionBatchIdempotency.reserve(
        req.userId!,
        idempotency_key,
        requestHash,
      );
      if (!reservation.owner) {
        if (reservation.record.status === 'completed') {
          const cached = reservation.record.response as { logs?: unknown[] } | null;
          if (cached && Array.isArray(cached.logs) && cached.logs.length > 0) {
            await recordValidDailyAction(req.userId!, 'nutrition').catch((error) => {
              console.error('POST /api/nutrition/logs/batch replay daily action error:', error);
            });
          }
          res.status(200).json(reservation.record.response);
          return;
        }
        res.status(409).json({ error: 'Este lote já está sendo processado. Tente novamente em instantes.' });
        return;
      }
    }

    const batchItems = prepared.map(({ food, quantity, grams }) => ({
      food,
      meal_type: mealType,
      quantity,
      grams,
      day_key: dayKey,
    }));
    const result = idempotency_key && requestHash
      ? await FoodLogs.createBatchIdempotent(req.userId!, idempotency_key, requestHash, batchItems)
      : { logs: await FoodLogs.createBatch(req.userId!, batchItems), idempotency_key: undefined };
    const { logs } = result;

    // Logging the meal is the user-visible operation. A transient failure while
    // updating the daily streak must not make a retry insert the same rows again.
    await recordValidDailyAction(req.userId!, 'nutrition').catch((error) => {
      console.error('POST /api/nutrition/logs/batch daily action error:', error);
    });
    void syncUserGamification(req.userId!).catch(() => undefined);
    res.status(201).json(idempotency_key ? result : { logs });
  } catch (error) {
    console.error('POST /api/nutrition/logs/batch error:', error);
    res.status(readErrorStatus(error)).json({ error: error instanceof Error ? error.message : 'Erro ao registrar alimentos.' });
  }
});

nutritionRouter.patch('/logs/:id', async (req: AuthRequest, res) => {
  try {
    const food =
      req.body?.food_id != null
        ? await Foods.getVisibleToUser(req.userId!, String(req.body.food_id))
        : undefined;
    if (req.body?.food_id != null && !food) {
      res.status(404).json({ error: 'Alimento não encontrado.' });
      return;
    }
    const updated = await FoodLogs.update(req.userId!, String(req.params.id), {
      meal_type: isMealType(req.body?.meal_type) ? req.body.meal_type : undefined,
      quantity: optionalNonNegativeNumber(req.body?.quantity, 'Quantidade'),
      grams: req.body?.grams === null ? null : optionalNonNegativeNumber(req.body?.grams, 'Gramas'),
      note:
        typeof req.body?.note === 'string' ? req.body.note.slice(0, FOOD_NOTE_MAX) : undefined,
      food: food ?? undefined,
    });
    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/nutrition/logs/:id error:', error);
    res.status(readErrorStatus(error)).json({ error: error instanceof Error ? error.message : 'Erro ao editar registro.' });
  }
});

nutritionRouter.delete('/logs/:id', async (req: AuthRequest, res) => {
  try {
    await FoodLogs.remove(req.userId!, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/nutrition/logs/:id error:', error);
    res.status(500).json({ error: 'Erro ao remover registro.' });
  }
});

nutritionRouter.post('/logs/clear-meal', async (req: AuthRequest, res) => {
  try {
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    const removed = await FoodLogs.removeMeal(req.userId!, dayKey, req.body.meal_type);
    res.json({ ok: true, removed });
  } catch (error) {
    console.error('POST /api/nutrition/logs/clear-meal error:', error);
    res.status(500).json({ error: 'Erro ao cancelar registro da refeição.' });
  }
});

nutritionRouter.post('/logs/repeat-meal', async (req: AuthRequest, res) => {
  try {
    const fromDay = typeof req.body?.from_day === 'string' ? req.body.from_day : getTodaySaoPaulo();
    const toDay = typeof req.body?.to_day === 'string' ? req.body.to_day : getTodaySaoPaulo();
    if (!isValidDayKey(fromDay) || !isValidDayKey(toDay)) {
      res.status(400).json({ error: 'Data inválida.' });
      return;
    }
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const rawIdempotency = req.body?.idempotency_key;
    if (typeof rawIdempotency !== 'string' || !rawIdempotency.trim() || rawIdempotency.length > 80) {
      res.status(400).json({ error: 'Chave de idempotência inválida.' });
      return;
    }
    const idempotencyKey = rawIdempotency;
    const sourceLogs = (await FoodLogs.listDay(req.userId!, fromDay))
      .filter((log) => log.meal_type === req.body.meal_type)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (sourceLogs.length === 0) {
      res.status(404).json({ error: 'Nenhum item nessa refeição.' });
      return;
    }
    if (sourceLogs.length > 40) {
      res.status(400).json({ error: 'Limite de itens para repetir refeição.' });
      return;
    }
    const prepared: Array<{
      food: NonNullable<Awaited<ReturnType<typeof Foods.getVisibleToUser>>>;
      quantity: number;
      grams?: number;
    }> = [];
    for (const log of sourceLogs) {
      const food = log.food_id ? await Foods.getVisibleToUser(req.userId!, log.food_id) : null;
      if (food && !food.archived_at) {
        prepared.push({ food, quantity: log.quantity, ...(log.grams != null ? { grams: log.grams } : {}) });
      }
    }
    if (prepared.length === 0) {
      res.status(201).json([]);
      return;
    }

    const requestHash = createHash('sha256')
      .update(JSON.stringify({
        from_day: fromDay,
        to_day: toDay,
        meal_type: req.body.meal_type,
        source_log_ids: sourceLogs.map((log) => log.id),
        items: prepared.map(({ food, quantity, grams }) => ({ food_id: food.id, quantity, grams: grams ?? null })),
      }))
      .digest('hex');
    if (idempotencyKey) {
      const reservation = await NutritionBatchIdempotency.reserve(req.userId!, idempotencyKey, requestHash);
      if (!reservation.owner) {
        if (reservation.record.status === 'completed') {
          const cached = reservation.record.response as { logs?: unknown } | unknown[] | null;
          const logs = Array.isArray(cached) ? cached : cached && typeof cached === 'object' ? cached.logs : [];
          if (Array.isArray(logs) && logs.length > 0) {
            await recordValidDailyAction(req.userId!, 'nutrition').catch((error) => {
              console.error('POST /api/nutrition/logs/repeat-meal replay daily action error:', error);
            });
          }
          res.status(200).json(Array.isArray(logs) ? logs : []);
          return;
        }
        res.status(409).json({ error: 'Esta refeição já está sendo processada. Tente novamente.' });
        return;
      }
    }

    const batchItems = prepared.map(({ food, quantity, grams }) => ({
      food,
      meal_type: req.body.meal_type as MealType,
      quantity,
      grams,
      day_key: toDay,
    }));
    const result = await FoodLogs.createBatchIdempotent(
      req.userId!,
      idempotencyKey,
      requestHash,
      batchItems,
    );
    await recordValidDailyAction(req.userId!, 'nutrition').catch((error) => {
      console.error('POST /api/nutrition/logs/repeat-meal daily action error:', error);
    });
    void syncUserGamification(req.userId!).catch(() => undefined);
    res.status(201).json(result.logs);
  } catch (error) {
    console.error('POST /api/nutrition/logs/repeat-meal error:', error);
    res.status(readErrorStatus(error)).json({ error: error instanceof Error ? error.message : 'Erro ao repetir refeição.' });
  }
});

nutritionRouter.get('/weight', async (req: AuthRequest, res) => {
  try {
    const all = req.query.days === 'all';
    const days = all ? null : Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const to = getTodaySaoPaulo();
    const from = all ? '1900-01-01' : addDaysSaoPaulo(to, -(days! - 1));
    const [logs, latest] = await Promise.all([
      WeightLogs.list(req.userId!, from, to),
      WeightLogs.latest(req.userId!),
    ]);
    res.json({ from, to, logs, latest });
  } catch (error) {
    console.error('GET /api/nutrition/weight error:', error);
    res.status(500).json({ error: 'Erro ao carregar peso.' });
  }
});

nutritionRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const to = getTodaySaoPaulo();
    const from = addDaysSaoPaulo(to, -(days - 1));
    const progress = await FoodLogs.periodProgress(
      req.userId!,
      from,
      to,
    );
    res.json({
      from,
      to,
      days,
      ...progress,
    });
  } catch (error) {
    console.error('GET /api/nutrition/stats error:', error);
    res.status(500).json({ error: 'Erro ao carregar estatísticas.' });
  }
});

nutritionRouter.post('/weight', async (req: AuthRequest, res) => {
  try {
    const weight = Number(req.body?.weight_kg);
    if (!Number.isFinite(weight) || weight < 30 || weight > 300) {
      res.status(400).json({ error: 'Peso inválido.' });
      return;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    const saved = await WeightLogs.upsert(req.userId!, {
      weight_kg: Math.round(weight * 10) / 10,
      day_key: dayKey,
      note: typeof req.body?.note === 'string' ? req.body.note.slice(0, FOOD_NOTE_MAX) : null,
    });
    // Espelha no perfil do usuário quando é o dia de hoje (fonte leve para metas).
    if (dayKey === getTodaySaoPaulo()) {
      try {
        await User.findByIdAndUpdate(req.userId!, { $set: { peso_kg: saved.weight_kg } });
      } catch {
        /* não bloqueia o log de peso */
      }
    }
    res.status(201).json(saved);
  } catch (error) {
    console.error('POST /api/nutrition/weight error:', error);
    res.status(500).json({ error: 'Erro ao registrar peso.' });
  }
});

function isRecipeDifficulty(value: unknown): value is RecipeDifficulty {
  return typeof value === 'string' && (RECIPE_DIFFICULTIES as string[]).includes(value);
}

function parseRecipeItems(raw: unknown): RecipeItemInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const items: RecipeItemInput[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const row = raw[i] as Record<string, unknown>;
    const food_id = String(row?.food_id ?? '').trim();
    if (!food_id) return null;
    items.push({
      food_id,
      quantity: row?.quantity != null ? Number(row.quantity) : 1,
      grams: row?.grams != null ? Number(row.grams) : null,
      position: row?.position != null ? Number(row.position) : i,
      note: typeof row?.note === 'string' ? row.note.slice(0, RECIPE_NOTE_MAX) : null,
    });
  }
  return items;
}

nutritionRouter.get('/recipes', async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const meal_type = isMealType(req.query.meal_type) ? req.query.meal_type : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const sourceRaw = typeof req.query.source === 'string' ? req.query.source : 'all';
    const source =
      sourceRaw === 'global' || sourceRaw === 'user' || sourceRaw === 'all' ? sourceRaw : 'all';
    const favorites_only =
      req.query.favorites === '1' ||
      req.query.favorites === 'true' ||
      req.query.mode === 'favorites';
    res.json(
      await Recipes.list(req.userId!, {
        q,
        meal_type,
        tag,
        source,
        favorites_only,
        limit: RECIPE_SEARCH_LIMIT,
      }),
    );
  } catch (error) {
    console.error('GET /api/nutrition/recipes error:', error);
    res.status(500).json({ error: 'Erro ao listar receitas.' });
  }
});

nutritionRouter.get('/recipes/:id', async (req: AuthRequest, res) => {
  try {
    const recipe = await Recipes.getById(req.userId!, String(req.params.id));
    if (!recipe) {
      res.status(404).json({ error: 'Receita não encontrada.' });
      return;
    }
    res.json(recipe);
  } catch (error) {
    console.error('GET /api/nutrition/recipes/:id error:', error);
    res.status(500).json({ error: 'Erro ao carregar receita.' });
  }
});

nutritionRouter.post('/recipes', async (req: AuthRequest, res) => {
  try {
    const existing = await Recipes.list(req.userId!, { source: 'user', limit: 500 });
    if (existing.length >= USER_RECIPES_MAX) {
      res.status(400).json({ error: 'Limite de receitas próprias atingido.' });
      return;
    }
    const name = String(req.body?.name ?? '').trim().slice(0, RECIPE_NAME_MAX);
    if (!name) {
      res.status(400).json({ error: 'Nome obrigatório.' });
      return;
    }
    const items = parseRecipeItems(req.body?.items);
    if (!items) {
      res.status(400).json({ error: 'Informe ao menos um alimento na receita.' });
      return;
    }
    for (const item of items) {
      const food = await Foods.getVisibleToUser(req.userId!, item.food_id);
      if (!food || food.archived_at) {
        res.status(400).json({ error: 'Alimento inválido na receita.' });
        return;
      }
    }
    const created = await Recipes.createUserRecipe(req.userId!, {
      name,
      description:
        typeof req.body?.description === 'string'
          ? req.body.description.slice(0, RECIPE_DESC_MAX)
          : null,
      servings: req.body?.servings != null ? Number(req.body.servings) : 1,
      prep_minutes: req.body?.prep_minutes != null ? Number(req.body.prep_minutes) : null,
      difficulty: isRecipeDifficulty(req.body?.difficulty) ? req.body.difficulty : 'easy',
      meal_types: Array.isArray(req.body?.meal_types)
        ? req.body.meal_types.filter(isMealType)
        : [],
      tags: Array.isArray(req.body?.tags)
        ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 20)
        : [],
      instructions: Array.isArray(req.body?.instructions)
        ? req.body.instructions.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 40)
        : [],
      items,
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/nutrition/recipes error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao criar receita.' });
  }
});

nutritionRouter.patch('/recipes/:id', async (req: AuthRequest, res) => {
  try {
    const items = req.body?.items !== undefined ? parseRecipeItems(req.body.items) : undefined;
    if (req.body?.items !== undefined && !items) {
      res.status(400).json({ error: 'Itens da receita inválidos.' });
      return;
    }
    if (items) {
      for (const item of items) {
        const food = await Foods.getVisibleToUser(req.userId!, item.food_id);
        if (!food || food.archived_at) {
          res.status(400).json({ error: 'Alimento inválido na receita.' });
          return;
        }
      }
    }
    const updated = await Recipes.updateUserRecipe(req.userId!, String(req.params.id), {
      name:
        typeof req.body?.name === 'string'
          ? req.body.name.trim().slice(0, RECIPE_NAME_MAX)
          : undefined,
      description:
        req.body?.description !== undefined
          ? String(req.body.description ?? '').slice(0, RECIPE_DESC_MAX)
          : undefined,
      servings: req.body?.servings != null ? Number(req.body.servings) : undefined,
      prep_minutes:
        req.body?.prep_minutes !== undefined
          ? req.body.prep_minutes == null
            ? null
            : Number(req.body.prep_minutes)
          : undefined,
      difficulty: isRecipeDifficulty(req.body?.difficulty) ? req.body.difficulty : undefined,
      meal_types: Array.isArray(req.body?.meal_types)
        ? req.body.meal_types.filter(isMealType)
        : undefined,
      tags: Array.isArray(req.body?.tags)
        ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 20)
        : undefined,
      instructions: Array.isArray(req.body?.instructions)
        ? req.body.instructions.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 40)
        : undefined,
      items: items ?? undefined,
    });
    res.json(updated);
  } catch (error) {
    console.error('PATCH /api/nutrition/recipes/:id error:', error);
    res.status(500).json({ error: 'Erro ao editar receita.' });
  }
});

nutritionRouter.delete('/recipes/:id', async (req: AuthRequest, res) => {
  try {
    await Recipes.archiveUserRecipe(req.userId!, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/nutrition/recipes/:id error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao arquivar receita.' });
  }
});

nutritionRouter.post('/recipes/:id/favorite', async (req: AuthRequest, res) => {
  try {
    const favorite = req.body?.favorite !== false;
    await Recipes.setFavorite(req.userId!, String(req.params.id), favorite);
    res.json({ ok: true, favorite });
  } catch (error) {
    console.error('POST /api/nutrition/recipes/:id/favorite error:', error);
    res.status(readErrorStatus(error)).json({ error: 'Erro ao atualizar favorito.' });
  }
});

nutritionRouter.post('/recipes/:id/log', async (req: AuthRequest, res) => {
  try {
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    const created = await Recipes.logAsMeal(req.userId!, String(req.params.id), {
      meal_type: req.body.meal_type,
      day_key: dayKey,
      servings: req.body?.servings != null ? Number(req.body.servings) : undefined,
      eaten_at: typeof req.body?.eaten_at === 'string' ? req.body.eaten_at : undefined,
      note:
        typeof req.body?.note === 'string' ? req.body.note.slice(0, FOOD_NOTE_MAX) : null,
    });
    if (created.length > 0) {
      await recordValidDailyAction(req.userId!, 'nutrition');
      void syncUserGamification(req.userId!).catch(() => undefined);
    }
    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/nutrition/recipes/:id/log error:', error);
    const status = readErrorStatus(error);
    const message =
      error instanceof Error && status < 500 ? error.message : 'Erro ao registrar receita.';
    res.status(status).json({ error: message });
  }
});

nutritionRouter.post('/meal-states/skip', async (req: AuthRequest, res) => {
  try {
    if (!isMealType(req.body?.meal_type)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const dayKey = resolveDayKey(req.body?.day_key);
    await NutritionDailyMealStates.upsertSkip(req.userId!, dayKey, req.body.meal_type);
    res.json({ ok: true, meal_type: req.body.meal_type, day_key: dayKey, status: 'skipped' });
  } catch (error) {
    console.error('POST /api/nutrition/meal-states/skip error:', error);
    res.status(500).json({ error: 'Erro ao pular refeição.' });
  }
});

nutritionRouter.delete('/meal-states/skip', async (req: AuthRequest, res) => {
  try {
    const mealType = req.body?.meal_type ?? req.query?.meal_type;
    if (!isMealType(mealType)) {
      res.status(400).json({ error: 'Tipo de refeição inválido.' });
      return;
    }
    const rawDay = req.body?.day_key ?? req.query?.day_key;
    const dayKey = resolveDayKey(rawDay);
    await NutritionDailyMealStates.clearSkip(req.userId!, dayKey, mealType);
    res.json({ ok: true, meal_type: mealType, day_key: dayKey });
  } catch (error) {
    console.error('DELETE /api/nutrition/meal-states/skip error:', error);
    res.status(500).json({ error: 'Erro ao desfazer refeição pulada.' });
  }
});

nutritionRouter.get('/meal-reward', async (req: AuthRequest, res) => {
  try {
    const status = await getNutritionMealRewardStatus(req.userId!);
    res.json(status);
  } catch (error) {
    console.error('GET /api/nutrition/meal-reward error:', error);
    res.status(500).json({ error: 'Erro ao carregar progresso das refeições.' });
  }
});

nutritionRouter.post('/meal-reward/claim', async (req: AuthRequest, res) => {
  try {
    const result = await claimNutritionMealReward(req.userId!);
    res.json(result);
  } catch (error) {
    console.error('POST /api/nutrition/meal-reward/claim error:', error);
    const status = readErrorStatus(error);
    const message =
      error instanceof Error && status < 500
        ? error.message
        : 'Erro ao resgatar recompensa de refeições.';
    res.status(status).json({ error: message });
  }
});

nutritionRouter.post('/import/parse', async (req: AuthRequest, res) => {
  try {
    const parsed = await parseNutritionImport({
      userId: req.userId!,
      text: typeof req.body?.text === 'string' ? req.body.text : undefined,
      pdf_base64: typeof req.body?.pdf_base64 === 'string' ? req.body.pdf_base64 : undefined,
    });
    res.json(parsed);
  } catch (error) {
    console.error('POST /api/nutrition/import/parse error:', error);
    res.status(500).json({ error: 'Erro ao importar o plano.' });
  }
});

nutritionRouter.post('/recommended/pin', async (req: AuthRequest, res) => {
  try {
    const meal = req.body?.meal_type;
    const foodName = String(req.body?.food_name ?? '').trim();
    const pin = req.body?.pin !== false;
    if (!isMealType(meal) || !foodName) {
      res.status(400).json({ error: 'Refeição ou alimento inválido.' });
      return;
    }
    const profile = await NutritionProfiles.getOrNull(req.userId!);
    if (!profile) {
      res.status(404).json({ error: 'Perfil nutricional não encontrado.' });
      return;
    }
    const pins = { ...(profile.preferences?.recommended_pins ?? {}) };
    const current = [...(pins[meal] ?? [])];
    const fold = foodName.toLowerCase();
    const next = pin
      ? [...current.filter((name) => name.toLowerCase() !== fold), foodName].slice(0, 3)
      : current.filter((name) => name.toLowerCase() !== fold);
    pins[meal] = next;
    const updated = await NutritionProfiles.upsert(req.userId!, {
      preferences: {
        ...profile.preferences,
        recommended_pins: pins,
      },
    });
    res.json(updated);
  } catch (error) {
    console.error('POST /api/nutrition/recommended/pin error:', error);
    res.status(500).json({ error: 'Erro ao atualizar fixação.' });
  }
});

nutritionRouter.post('/recommended/swap', async (req: AuthRequest, res) => {
  try {
    const meal = req.body?.meal_type;
    if (!isMealType(meal)) {
      res.status(400).json({ error: 'Refeição inválida.' });
      return;
    }
    const profile = await NutritionProfiles.getOrNull(req.userId!);
    if (!profile) {
      res.status(404).json({ error: 'Perfil nutricional não encontrado.' });
      return;
    }
    const swap = { ...(profile.preferences?.recommended_swap_nonce ?? {}) };
    swap[meal] = Math.max(0, Number(swap[meal] ?? 0)) + 1;
    const imported = profile.preferences?.imported_meal_plan;
    const nextImported =
      imported && Array.isArray(imported.meals)
        ? {
            ...imported,
            meals: imported.meals.filter((entry) => entry.meal_type !== meal),
          }
        : imported;
    const updated = await NutritionProfiles.upsert(req.userId!, {
      preferences: {
        ...profile.preferences,
        recommended_swap_nonce: swap,
        imported_meal_plan:
          nextImported && nextImported.meals.length > 0 ? nextImported : null,
      },
    });
    res.json(updated);
  } catch (error) {
    console.error('POST /api/nutrition/recommended/swap error:', error);
    res.status(500).json({ error: 'Erro ao trocar sugestão.' });
  }
});
