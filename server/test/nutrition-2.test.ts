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
  NUTRITION_MEAL_REWARD_LEAVES,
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
      cosmeticos: { moedas: 200, moedas_total_ganhas: 200 },
    })),
  },
  sanitizeUser: (user: unknown) => user,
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
    expect(summary.totals.calories).toBeGreaterThan(0);
    expect(summary.calorie_target).toBe(2000);
    expect(summary.plan_vs_target_pct).not.toBeNull();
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
    expect(status.leaves).toBe(NUTRITION_MEAL_REWARD_LEAVES);
    expect(status.claimed).toBe(false);
  });

  it('claim repetido retorna already_claimed sem novo grant lógico', async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: {
          status: 'awarded',
          leaves: 100,
          claimed_at: '2026-09-12T12:00:00.000Z',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          status: 'already_claimed',
          leaves: 100,
          claimed_at: '2026-09-12T12:00:00.000Z',
        },
        error: null,
      });

    fromMock.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                user_id: 'u1',
                day_key: '2026-09-12',
                claimed_at: '2026-09-12T12:00:00.000Z',
                leaves_awarded: 100,
              },
              error: null,
            }),
          }),
        }),
      }),
    });

    const first = await claimNutritionMealReward('u1');
    const second = await claimNutritionMealReward('u1');
    expect(first.already_claimed).toBe(false);
    expect(second.already_claimed).toBe(true);
    expect(first.leaves).toBe(100);
    expect(second.leaves).toBe(100);
    expect(rpcMock).toHaveBeenCalledTimes(2);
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
});
