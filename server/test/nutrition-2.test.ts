import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  buildRecommendedMealPlan,
  pinMealPlanFood,
  swapMealPlanFood,
  unpinMealPlanFood,
  summarizeMealPlanDay,
  mealPlanContainsHeavyDish,
  buildMealSlotProgress,
  isDailyMealProgressComplete,
  resolvePlannedMealSlots,
  parseNutritionPlanText,
  matchImportedItemsToFoods,
  estimateNutritionTargets,
  enrichMealPlanWithCatalog,
  pickRecipeSuggestion,
} from '../../shared/nutrition/index.js';

const rpcMock = vi.fn();
const fromMock = vi.fn();

vi.mock('../src/db.js', () => ({
  getSupabase: () => ({
    from: (...args: unknown[]) => fromMock(...args),
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

vi.mock('../src/domain/User.js', () => ({
  User: {
    findById: vi.fn(async () => ({
      id: 'u1',
      gamificacao: { nivel_xp: 100, conquistas: [] },
      cosmeticos: { moedas: 200, moedas_total_ganhas: 200, desbloqueados: [] },
      preferencias: {},
      gems: 0,
      save: vi.fn(async function save(this: unknown) {
        return this;
      }),
    })),
  },
  sanitizeUser: (user: unknown) => user,
}));

vi.mock('../src/services/daily-gift.js', () => ({
  rollDailyGiftReward: vi.fn(() => ({ type: 'leaves', leaves: 22 })),
  rollDailyGiftRewardPair: vi.fn(() => ({
    candidate: { type: 'leaves', leaves: 22 },
    nonXp: { type: 'leaves', leaves: 18 },
  })),
  applyDailyGiftReward: vi.fn((_user: unknown, payload: unknown) => payload),
}));

vi.mock('../src/repositories/nutrition-repository.js', () => ({
  NutritionProfiles: {
    getOrNull: vi.fn(async () => ({
      user_id: 'u1',
      goal: 'maintain',
      preferences: {
        planned_meal_slots: ['breakfast', 'lunch', 'snack', 'dinner'],
      },
    })),
  },
  FoodLogs: {
    listDay: vi.fn(async () => [
      { meal_type: 'breakfast' },
      { meal_type: 'lunch' },
      { meal_type: 'snack' },
      { meal_type: 'dinner' },
    ]),
  },
  NutritionDailyMealStates: {
    listSkippedMealTypes: vi.fn(async () => []),
  },
}));

import {
  claimNutritionMealReward,
  getNutritionMealRewardStatus,
} from '../src/services/nutrition-meal-reward.js';

describe('planned meal slots', () => {
  it('usa planned_meal_slots explícitos', () => {
    expect(
      resolvePlannedMealSlots({
        planned_meal_slots: ['breakfast', 'dinner'],
      }),
    ).toEqual(['breakfast', 'dinner']);
  });

  it('progresso completo só com todos os slots', () => {
    const slots = buildMealSlotProgress(['breakfast', 'lunch'], {
      breakfast: 1,
      lunch: 0,
    });
    expect(isDailyMealProgressComplete(slots)).toBe(false);
    slots[1]!.complete = true;
    slots[1]!.log_count = 1;
    expect(isDailyMealProgressComplete(slots)).toBe(true);
  });
});

describe('recommended meal plan meal_type hard rules', () => {
  const remaining = { calories: 900, protein_g: 60, carbs_g: 100, fat_g: 30 };

  it('breakfast padrão nunca recebe arroz/feijão/macarrão', () => {
    for (let nonce = 0; nonce < 12; nonce += 1) {
      const plan = buildRecommendedMealPlan({
        goal: 'gain',
        remaining,
        planned_slots: ['breakfast'],
        userId: 'u-breakfast',
        dayKey: '2026-09-12',
        swap_nonce: { breakfast: nonce },
      });
      expect(mealPlanContainsHeavyDish(plan[0]!)).toBe(false);
      for (const food of plan[0]!.foods) {
        expect(food.name.toLowerCase()).not.toMatch(/arroz|feij[aã]o|macarr/);
      }
    }
  });

  it('lunch pode incluir arroz/feijão', () => {
    const plan = buildRecommendedMealPlan({
      goal: 'maintain',
      remaining,
      planned_slots: ['lunch'],
      userId: 'u-lunch',
      dayKey: '2026-09-12',
    });
    const names = plan[0]!.foods.map((f) => f.name.toLowerCase()).join(' ');
    expect(names.includes('arroz') || names.includes('feijão') || names.includes('frango')).toBe(
      true,
    );
  });

  it('swap mantém meal_type e não traz prato pesado no café', () => {
    const base = {
      goal: 'maintain' as const,
      remaining,
      planned_slots: ['breakfast' as const],
      userId: 'u-swap',
      dayKey: '2026-09-12',
      swap_nonce: { breakfast: 0 },
    };
    const first = buildRecommendedMealPlan(base)[0]!;
    const swapped = swapMealPlanFood(first, { ...base, swap_nonce: { breakfast: 0 } });
    expect(swapped.meal_type).toBe('breakfast');
    expect(mealPlanContainsHeavyDish(swapped)).toBe(false);
  });

  it('summarizeMealPlanDay compara com a meta', () => {
    const meals = buildRecommendedMealPlan({
      goal: 'maintain',
      remaining,
      planned_slots: ['breakfast', 'lunch'],
      userId: 'u-sum',
      dayKey: '2026-09-12',
    });
    const summary = summarizeMealPlanDay(meals, 2000, 'maintain');
    expect(summary.totals.known).toBe(false);
    expect(summary.calorie_target).toBe(2000);
    expect(summary.plan_vs_target_pct).toBeNull();
  });

  it.each(['vegetarian', 'vegan', 'lactose_free'] as const)('respects %s in pinned/fallback and swapped suggestions', (diet_style) => {
    const blocked = diet_style === 'vegan'
      ? /ovo|frango|peru|atum|carne|peixe|presunto|leite|iogurte|queijo|whey|mingau/i
      : diet_style === 'vegetarian'
        ? /frango|peru|atum|carne|peixe|presunto/i
        : /leite|iogurte|queijo|whey|mingau/i;
    for (let nonce = 0; nonce < 30; nonce += 1) {
      for (const meal of ['breakfast', 'lunch', 'snack', 'dinner', 'supper'] as const) {
        const input = { goal: 'gain' as const, remaining, diet_style, planned_slots: [meal], pins: { [meal]: ['Pão integral'] }, userId: 'diet-qa', dayKey: '2026-10-01', swap_nonce: { [meal]: nonce } };
        const [suggestion] = buildRecommendedMealPlan(input);
        expect(suggestion!.foods.every((food) => !blocked.test(food.name))).toBe(true);
        const swapped = swapMealPlanFood(suggestion!, input);
        expect(swapped.foods.every((food) => !blocked.test(food.name))).toBe(true);
      }
    }
  });

  it('uses exact catalog names and one serving for automatic recommendations', () => {
    const catalog = [
      { id: 'oats', name: 'Aveia em flocos', name_fold: 'aveia em flocos', calories: 118, protein_g: 4.2, carbs_g: 20, fat_g: 2.3 },
      { id: 'banana', name: 'Banana prata', name_fold: 'banana prata', calories: 98, protein_g: 1.3, carbs_g: 26, fat_g: .1 },
      { id: 'peanut', name: 'Pasta de amendoim', name_fold: 'pasta de amendoim', calories: 90, protein_g: 3, carbs_g: 3, fat_g: 8 },
    ].map((food) => ({ ...food, owner_user_id: null, source: 'global' as const, emoji: null, brand: null, serving_description: '1 porção', serving_grams: 30, fiber_g: null, sodium_mg: null, verified: true, archived_at: null, created_at: '', updated_at: '' }));
    let breakfast = buildRecommendedMealPlan({ goal: 'gain', remaining, diet_style: 'vegan', planned_slots: ['breakfast'], userId: 'qa' });
    for (let nonce = 0; nonce < 20 && !breakfast[0]!.foods.some((food) => food.name === 'Aveia em flocos'); nonce += 1) {
      breakfast = buildRecommendedMealPlan({ goal: 'gain', remaining, diet_style: 'vegan', planned_slots: ['breakfast'], userId: 'qa', swap_nonce: { breakfast: nonce } });
    }
    expect(breakfast[0]!.foods.map((food) => food.name)).toEqual(['Aveia em flocos', 'Banana prata', 'Pasta de amendoim']);
    const [resolved] = enrichMealPlanWithCatalog(breakfast, catalog);
    expect(resolved!.foods.every((food) => food.food_id && food.resolved_quantity === 1)).toBe(true);
    expect(resolved!.macros).toMatchObject({ calories: 306, known: true });
  });

  it.each([
    { label: 'avoided banana', preferences: { avoid_foods: ['banana'] }, blocked: /banana/i },
    { label: 'gluten allergy', preferences: { allergies: ['glúten'] }, blocked: /granola|pão|macarrão|trigo/i },
  ])('filters $label after resolving prepared dish names', ({ preferences, blocked }) => {
    for (let nonce = 0; nonce < 30; nonce += 1) {
      const input = {
        goal: 'maintain' as const,
        remaining,
        planned_slots: ['supper' as const],
        userId: 'restriction-qa',
        dayKey: '2026-10-01',
        swap_nonce: { supper: nonce },
        ...preferences,
      };
      const [suggestion] = buildRecommendedMealPlan(input);
      expect(suggestion!.foods.length).toBeGreaterThan(0);
      expect(suggestion!.foods.every((food) => !blocked.test(food.name))).toBe(true);
      const swapped = swapMealPlanFood(suggestion!, input);
      expect(swapped.foods.every((food) => !blocked.test(food.name))).toBe(true);
    }
  });
});

describe('recommended meal plan pin/swap', () => {
  const baseInput = {
    goal: 'maintain' as const,
    remaining: { calories: 400, protein_g: 30, carbs_g: 40, fat_g: 15 },
    planned_slots: ['breakfast' as const],
    userId: 'user-a',
    dayKey: '2026-09-12',
  };

  it('fixa e desafixa sem trocar o nome', () => {
    const plan = buildRecommendedMealPlan(baseInput);
    const first = plan[0]!;
    const name = first.foods[0]!.name;
    const pinned = pinMealPlanFood(first, name);
    expect(pinned.foods.find((f) => f.name === name)?.pinned).toBe(true);
    const unpinned = unpinMealPlanFood(pinned, name);
    expect(unpinned.foods.find((f) => f.name === name)?.pinned).toBe(false);
  });

  it('itens fixados permanecem após rebuild com pins', () => {
    const plan = buildRecommendedMealPlan(baseInput);
    const pinnedName = plan[0]!.foods[0]!.name;
    const rebuilt = buildRecommendedMealPlan({
      ...baseInput,
      pins: { breakfast: [pinnedName] },
      swap_nonce: { breakfast: 9 },
    });
    expect(rebuilt[0]!.foods[0]).toEqual({ name: pinnedName, pinned: true });
  });

  it('swap muda um item não fixado de forma determinística', () => {
    const plan = buildRecommendedMealPlan(baseInput)[0]!;
    const swapped = swapMealPlanFood(plan, {
      ...baseInput,
      swap_nonce: { breakfast: 0 },
    });
    const unpinnedBefore = plan.foods.filter((f) => !f.pinned).map((f) => f.name);
    const unpinnedAfter = swapped.foods.filter((f) => !f.pinned).map((f) => f.name);
    expect(unpinnedAfter.join('|')).not.toEqual(unpinnedBefore.join('|'));
  });
});

describe('nutrition meal reward claim idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('status marca complete quando todos os slots têm log', async () => {
    fromMock.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });
    const status = await getNutritionMealRewardStatus('u1', '2026-09-12');
    expect(status.complete).toBe(true);
    expect(status.claimed).toBe(false);
    expect(status.reward).toBeNull();
    // Preview leaves only after claim; unclaimed gift uses pool, not fixed 100.
    expect(status.leaves).toBe(0);
  });

  it('claim repetido retorna already_claimed com o mesmo reward_payload', async () => {
    const storedReward = { type: 'leaves' as const, leaves: 22 };
    let claimedRow: Record<string, unknown> | null = null;

    fromMock.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: claimedRow, error: null }),
          }),
        }),
      }),
    }));

    rpcMock.mockImplementation(async (_name: string, args: { p_reward: unknown }) => {
      if (!claimedRow) {
        claimedRow = {
          user_id: 'u1',
          day_key: '2026-09-12',
          claimed_at: '2026-09-12T12:00:00.000Z',
          leaves_awarded: 22,
          reward_payload: args.p_reward,
          slots_snapshot: [],
        };
        return {
          data: {
            status: 'awarded',
            reward: args.p_reward,
            leaves: 22,
            claimed_at: claimedRow.claimed_at,
          },
          error: null,
        };
      }
      return {
        data: {
          status: 'already_claimed',
          reward: claimedRow.reward_payload,
          leaves: claimedRow.leaves_awarded,
          claimed_at: claimedRow.claimed_at,
        },
        error: null,
      };
    });

    const first = await claimNutritionMealReward('u1');
    const second = await claimNutritionMealReward('u1');
    expect(first.already_claimed).toBe(false);
    expect(second.already_claimed).toBe(true);
    expect(first.reward).toEqual(storedReward);
    expect(second.reward).toEqual(first.reward);
    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[0]?.[0]).toBe('claim_nutrition_meal_reward_atomic');
  });

  it('corrida/retry devolve o reward persistido sem segundo grant lógico', async () => {
    const persisted = { type: 'xp' as const, xp: 35 };
    fromMock.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                user_id: 'u1',
                day_key: '2026-09-12',
                claimed_at: '2026-09-12T12:00:00.000Z',
                leaves_awarded: 0,
                reward_payload: persisted,
                slots_snapshot: [],
              },
              error: null,
            }),
          }),
        }),
      }),
    }));
    rpcMock.mockResolvedValue({
      data: {
        status: 'already_claimed',
        reward: persisted,
        leaves: 0,
        claimed_at: '2026-09-12T12:00:00.000Z',
      },
      error: null,
    });

    const [a, b] = await Promise.all([
      claimNutritionMealReward('u1'),
      claimNutritionMealReward('u1'),
    ]);
    expect(a.already_claimed).toBe(true);
    expect(b.already_claimed).toBe(true);
    expect(a.reward).toEqual(persisted);
    expect(b.reward).toEqual(persisted);
  });
});

describe('nutrition plan import parser', () => {
  it('reconhece refeições e itens com quantidade', () => {
    const parsed = parseNutritionPlanText(`
Café da manhã 07:30
1 banana
2 ovos
Almoço 12:30
150 g frango grelhado
arroz
`);
    expect(parsed.scanned).toBe(false);
    expect(parsed.meals.map((m) => m.meal_type)).toEqual(['breakfast', 'lunch']);
    expect(parsed.meals[0]!.items[0]!.food_query.toLowerCase()).toContain('banana');
  });

  it('preserva quantidades, frações e unidades sem confundir marcador de lista', () => {
    const parsed = parseNutritionPlanText(`
Almoço 12:00
1. 150 g arroz
• 2 ovos
0,5 kg batata
1/2 xícara feijão
`);
    const items = parsed.meals[0]!.items;
    expect(items.map((item) => item.food_query)).toEqual(['arroz', 'ovos', 'batata', 'feijão']);
    expect(items.map((item) => [item.quantity, item.unit])).toEqual([
      [150, 'g'],
      [2, null],
      [500, 'g'],
      [0.5, 'xícara'],
    ]);
  });
});

describe('nutrition plan import raw lines', () => {
  it('keeps list markers and parses compact amounts without losing servings', () => {
    const parsed = parseNutritionPlanText(`
Lunch 12:00
1. 150g rice
2 eggs
1 unidade banana
`);
    const items = parsed.meals[0]!.items;
    expect(items.map((item) => item.raw_line)).toEqual(['1. 150g rice', '2 eggs', '1 unidade banana']);
    expect(items.map((item) => [item.food_query, item.quantity, item.unit])).toEqual([
      ['rice', 150, 'g'],
      ['eggs', 2, null],
      ['banana', 1, 'unidade'],
    ]);
  });

  it('matches only an exact catalog name and keeps approximations pending', () => {
    const parsed = parseNutritionPlanText(`
Lunch 12:00
150 g rice with vegetables and protein
`);
    const matched = matchImportedItemsToFoods(parsed, [
      { name: 'Brown rice', name_fold: 'brown rice' },
    ]);
    expect(matched.meals[0]?.items[0]).toMatchObject({
      matched_food_name: null,
      status: 'unmatched',
      raw_line: '150 g rice with vegetables and protein',
    });
  });
});

describe('nutrition plan macro provenance', () => {
  const basePlan = {
    slot_id: 'imported:lunch:1',
    meal_type: 'lunch' as const,
    foods: [{ name: 'Rice', pinned: true, quantity: 150, unit: 'g' }],
    message: 'Imported',
    macros: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: false },
  };
  const catalogFood = {
    id: 'food-rice', owner_user_id: null, source: 'global' as const, name: 'Rice', emoji: null,
    brand: null, serving_description: '100 g', serving_grams: 100, calories: 120,
    protein_g: 3, carbs_g: 25, fat_g: 1, fiber_g: 2, sodium_mg: null,
    name_fold: 'rice', verified: true, archived_at: null, created_at: '', updated_at: '',
  };

  it('scales catalog values for grams and leaves unsupported household units unknown', () => {
    const [scaled] = enrichMealPlanWithCatalog([basePlan], [catalogFood]);
    expect(scaled?.foods[0]).toMatchObject({ food_id: 'food-rice', resolved_quantity: 1.5 });
    expect(scaled?.macros).toMatchObject({ calories: 180, protein_g: 4.5, known: true });

    const [pending] = enrichMealPlanWithCatalog([{
      ...basePlan,
      foods: [{ name: 'Rice', pinned: true, quantity: 0.5, unit: 'xícara' }],
    }], [catalogFood]);
    expect(pending?.foods[0]).toMatchObject({ food_id: null, macros: null });
    expect(pending?.macros.known).toBe(false);
  });

  it('does not assume one serving when an imported amount is missing', () => {
    const [pending] = enrichMealPlanWithCatalog([{
      ...basePlan,
      foods: [{ name: 'Rice', pinned: true, quantity: null, unit: null }],
    }], [catalogFood]);
    expect(pending?.foods[0]).toMatchObject({ food_id: null, resolved_quantity: null, macros: null });
    expect(pending?.macros.known).toBe(false);
  });

  it('resolves exact legacy catalog names that stored a hyphenated name_fold', () => {
    const [resolved] = enrichMealPlanWithCatalog([{
      ...basePlan, slot_id: 'planned:lunch', foods: [{ name: 'Batata-doce cozida', pinned: false }],
    }], [{ ...catalogFood, id: 'sweet-potato', name: 'Batata-doce cozida', name_fold: 'batata-doce cozida' }]);
    expect(resolved?.foods[0]).toMatchObject({ food_id: 'sweet-potato', resolved_quantity: 1 });
    expect(resolved?.macros.known).toBe(true);
  });
});

describe('nutrition target estimator safety', () => {
  const base = {
    goal: 'maintain' as const,
    sexo: 'masculino' as const,
    idade: 21,
    peso_kg: 50,
    altura_cm: 176,
    activity_factor: 1.375,
  };

  it('não estima para menores de idade', () => {
    expect(estimateNutritionTargets({ ...base, idade: 17 })).toBeNull();
  });

  it('não mascara um alvo fora do envelope calórico', () => {
    expect(estimateNutritionTargets(base)).toBeNull();
  });
});

describe('recipe suggestion restrictions', () => {
  it('does not recommend a recipe without ingredient data when restrictions are active', () => {
    const recipe = {
      id: 'r1', owner_user_id: null, source: 'global' as const, name: 'Quick meal',
      description: null, servings: 1, prep_minutes: 5, difficulty: 'easy' as const,
      meal_types: ['lunch' as const], tags: [], instructions: [], verified: true,
      archived_at: null, created_at: '', updated_at: '',
    };
    expect(pickRecipeSuggestion([recipe], { seed: '2026-09-23' })).toEqual(recipe);
    expect(pickRecipeSuggestion([recipe], { has_unverified_food_restrictions: true })).toBeNull();
  });
});
