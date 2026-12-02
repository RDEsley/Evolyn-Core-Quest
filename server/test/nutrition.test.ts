import { describe, expect, it } from 'vitest';
import {
  balanceSuggestions,
  mergeWeightLog,
  normalizeWeightReminder,
  NUTRITION_DATASET_PROVENANCE_V1,
  estimateNutritionTargets,
  scaleMealPlanToTarget,
  resolveServingMultiplier,
  scaleMacros,
  sumMacros,
  summarizeWeightLogs,
  validateFoodMacros,
} from '../../shared/nutrition/index.js';
import { foldText } from '../../shared/utils/text-fold.js';

describe('nutrition macros', () => {
  const base = { calories: 100, protein_g: 10, carbs_g: 20, fat_g: 5, fiber_g: 2 };

  it('escala 0.5 / 1 / 1.5 / 2 porções', () => {
    expect(scaleMacros(base, 0.5).calories).toBe(50);
    expect(scaleMacros(base, 1).protein_g).toBe(10);
    expect(scaleMacros(base, 1.5).carbs_g).toBe(30);
    expect(scaleMacros(base, 2).fat_g).toBe(10);
  });

  it('escala por gramas quando serving_grams conhecido', () => {
    const m = resolveServingMultiplier({ grams: 50, serving_grams: 100 });
    expect(m).toBe(0.5);
    expect(scaleMacros(base, m).calories).toBe(50);
  });

  it('soma refeição/dia sem NaN/negativo', () => {
    const total = sumMacros([scaleMacros(base, 1), scaleMacros(base, 0.5)]);
    expect(total.calories).toBe(150);
    expect(total.protein_g).toBe(15);
    expect(Object.values(total).every((v) => v == null || (Number.isFinite(v) && v >= 0))).toBe(
      true,
    );
  });

  it('valida macros', () => {
    expect(validateFoodMacros({ name: '', calories: 1, protein_g: 0, carbs_g: 0, fat_g: 0 })).toBeTruthy();
    expect(
      validateFoodMacros({ name: 'Ovo', calories: -1, protein_g: 0, carbs_g: 0, fat_g: 0 }),
    ).toBeTruthy();
    expect(
      validateFoodMacros({ name: 'Ovo', calories: 74, protein_g: 6, carbs_g: 1, fat_g: 5 }),
    ).toBeNull();
  });

  it('busca fold sem acento', () => {
    expect(foldText('Feijão').includes('feijao')).toBe(true);
  });
});

describe('nutrition targets', () => {
  it('estima manutenção com dados completos', () => {
    const result = estimateNutritionTargets({
      goal: 'maintain',
      sexo: 'masculino',
      idade: 30,
      peso_kg: 75,
      altura_cm: 175,
      activity_factor: 1.375,
    });
    expect(result).not.toBeNull();
    expect(result!.calorie_target).toBeGreaterThan(1500);
    expect(result!.protein_target_g).toBeGreaterThan(50);
  });

  it('perda usa déficit conservador', () => {
    const maintain = estimateNutritionTargets({
      goal: 'maintain',
      sexo: 'feminino',
      idade: 28,
      peso_kg: 65,
      altura_cm: 165,
    })!;
    const lose = estimateNutritionTargets({
      goal: 'lose',
      sexo: 'feminino',
      idade: 28,
      peso_kg: 65,
      altura_cm: 165,
    })!;
    expect(lose.calorie_target).toBeLessThan(maintain.calorie_target);
    expect(maintain.calorie_target - lose.calorie_target).toBeLessThanOrEqual(400);
  });

  it('estima manter e ganhar para pessoas magras (antes travava o setup)', () => {
    const lean = { sexo: 'masculino' as const, idade: 21, peso_kg: 50.5, altura_cm: 176 };
    const maintain = estimateNutritionTargets({ goal: 'maintain', ...lean });
    const gain = estimateNutritionTargets({ goal: 'gain', ...lean });
    const lose = estimateNutritionTargets({ goal: 'lose', ...lean });
    expect(maintain).not.toBeNull();
    expect(gain!.calorie_target).toBeGreaterThan(maintain!.calorie_target);
    expect(lose!.calorie_target).toBeGreaterThanOrEqual(lose!.bmr - 10);
  });

  it('nível de atividade aumenta a meta', () => {
    const base = { goal: 'maintain' as const, sexo: 'feminino' as const, idade: 30, peso_kg: 60, altura_cm: 165 };
    const sedentary = estimateNutritionTargets({ ...base, activity_factor: 1.2 })!;
    const intense = estimateNutritionTargets({ ...base, activity_factor: 1.725 })!;
    expect(intense.calorie_target).toBeGreaterThan(sedentary.calorie_target);
  });

  it('sem dados não estima', () => {
    expect(estimateNutritionTargets({ goal: 'maintain' })).toBeNull();
    expect(estimateNutritionTargets({ goal: 'track', peso_kg: 70, altura_cm: 170, idade: 25, sexo: 'masculino' })).toBeNull();
  });
});

describe('balance suggestions', () => {
  it('sugere proteína quando falta', () => {
    const tips = balanceSuggestions({
      goal: 'maintain',
      remaining: { calories: 400, protein_g: 40, carbs_g: 10, fat_g: 5 },
    });
    expect(tips.some((t) => t.kind === 'protein')).toBe(true);
    expect(tips.length).toBeLessThanOrEqual(3);
    expect(tips[0]?.foodHints).toBeDefined();
  });

  it('gain prioriza energia densa e mensagens suaves', () => {
    const tips = balanceSuggestions({
      goal: 'gain',
      remaining: { calories: 600, protein_g: 30, carbs_g: 50, fat_g: 15 },
      userId: 'user-a',
      dayKey: '2026-09-07',
      meal_type: 'snack',
    });
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.some((t) => t.kind === 'energy' || t.kind === 'protein' || t.kind === 'meal')).toBe(
      true,
    );
    const joined = tips.map((t) => t.message).join(' ').toLowerCase();
    expect(joined.includes('coma menos')).toBe(false);
    expect(joined.includes('queime')).toBe(false);
  });

  it('respeita alergia a amendoim nas dicas', () => {
    const tips = balanceSuggestions({
      goal: 'gain',
      remaining: { calories: 500, protein_g: 20, carbs_g: 40, fat_g: 20 },
      allergies: ['Amendoim'],
      userId: 'user-b',
      dayKey: '2026-09-07',
    });
    const hints = tips.flatMap((t) => t.foodHints).join(' ').toLowerCase();
    expect(hints.includes('amendoim')).toBe(false);
  });

  it('é determinístico para o mesmo seed', () => {
    const input = {
      goal: 'maintain' as const,
      remaining: { calories: 350, protein_g: 30, carbs_g: 45, fat_g: 12 },
      userId: 'same-user',
      dayKey: '2026-09-07',
      meal_type: 'lunch' as const,
    };
    const a = balanceSuggestions(input);
    const b = balanceSuggestions(input);
    expect(a.map((t) => t.message)).toEqual(b.map((t) => t.message));
  });

  it('keeps food and recipe tips compatible with vegan and combined restrictions', () => {
    for (let seed = 0; seed < 25; seed += 1) {
      const veganTips = balanceSuggestions({
        goal: 'gain', remaining: { calories: 800, protein_g: 50, carbs_g: 80, fat_g: 25 },
        diet_style: 'vegan', userId: `diet-${seed}`, dayKey: '2026-10-01',
      });
      const hints = veganTips.flatMap((tip) => [...tip.foodHints, tip.recipeHint ?? '']).join(' ');
      expect(hints).not.toMatch(/ovo|frango|peru|atum|carne|peixe|leite|iogurte|queijo/i);

      const restrictedTips = balanceSuggestions({
        goal: 'gain', remaining: { calories: 800, protein_g: 50, carbs_g: 80, fat_g: 25 },
        vegetarian: true, lactose_free: true, userId: `diet-${seed}`, dayKey: '2026-10-01',
      });
      const restricted = restrictedTips.flatMap((tip) => [...tip.foodHints, tip.recipeHint ?? '']).join(' ');
      expect(restricted).not.toMatch(/frango|peru|atum|carne|peixe|leite|iogurte|queijo/i);
    }
  });
});

describe('nutrition weight progression', () => {
  const log = (day_key: string, weight_kg: number, id = day_key) => ({
    id,
    user_id: 'user',
    weight_kg,
    day_key,
    recorded_at: `${day_key}T12:00:00.000Z`,
    note: null,
    created_at: `${day_key}T12:00:00.000Z`,
  });

  it('keeps one canonical point per day and refreshes its value', () => {
    const merged = mergeWeightLog(
      [log('2026-09-07', 70), log('2026-09-08', 69.8, 'old')],
      log('2026-09-08', 69.5, 'same-row'),
    );
    expect(merged).toHaveLength(2);
    expect(merged.at(-1)).toMatchObject({ weight_kg: 69.5, id: 'same-row' });
  });

  it('summarizes empty, one-point and multiple-point charts', () => {
    expect(summarizeWeightLogs([])).toBeNull();
    expect(summarizeWeightLogs([log('2026-09-08', 70)])).toMatchObject({ delta: 0, trend: 'stable' });
    expect(summarizeWeightLogs([log('2026-09-07', 71), log('2026-09-08', 70)])).toMatchObject({
      first: 71,
      current: 70,
      delta: -1,
      trend: 'down',
    });
  });

  it('normalizes invalid reminder preferences safely', () => {
    expect(normalizeWeightReminder({ cadence: 'monthly', time: '08:30', day_of_month: 40 })).toMatchObject({
      cadence: 'monthly',
      time: '08:30',
      day_of_month: 31,
    });
    expect(normalizeWeightReminder({ cadence: 'wat' }).cadence).toBe('off');
  });

  it('keeps explicit dataset provenance instead of claiming an external import', () => {
    expect(NUTRITION_DATASET_PROVENANCE_V1.externalImportsEnabled).toBe(false);
    expect(NUTRITION_DATASET_PROVENANCE_V1.catalog).toBe('evolyn_br_curated');
  });
});

describe('scaleMealPlanToTarget', () => {
  const food = (calories: number) => ({
    name: 'Arroz',
    pinned: false,
    food_id: 'f1',
    resolved_quantity: 1,
    catalog_macros: { calories, protein_g: 5, carbs_g: 40, fat_g: 1, fiber_g: 1 },
    macros: { calories, protein_g: 5, carbs_g: 40, fat_g: 1, fiber_g: 1 },
  });
  const meal = (meal_type: 'breakfast' | 'lunch' | 'snack' | 'dinner', calories: number, slot_id?: string) => ({
    slot_id: slot_id ?? `planned:${meal_type}`,
    meal_type,
    message: '',
    foods: [food(calories)],
    macros: { calories, protein_g: 5, carbs_g: 40, fat_g: 1, known: true },
  });

  it('aproxima o dia da meta ajustando porções', () => {
    const plan = [meal('breakfast', 250), meal('lunch', 300), meal('snack', 150), meal('dinner', 300)];
    const scaled = scaleMealPlanToTarget(plan, 2400);
    const total = scaled.reduce((sum, item) => sum + item.macros.calories, 0);
    expect(total).toBeGreaterThan(2400 * 0.85);
    expect(total).toBeLessThan(2400 * 1.15);
    expect(scaled[1]!.foods[0]!.quantity).toBeGreaterThan(1);
  });

  it('não mexe em plano importado nem sem meta', () => {
    const plan = [meal('lunch', 300, 'imported:0:lunch')];
    expect(scaleMealPlanToTarget(plan, 2400)).toEqual(plan);
    const auto = [meal('lunch', 300)];
    expect(scaleMealPlanToTarget(auto, null)).toEqual(auto);
  });
});
