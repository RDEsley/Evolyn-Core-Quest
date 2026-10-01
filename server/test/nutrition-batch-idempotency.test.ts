import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  fileURLToPath(
    new URL('../../supabase/migrations/20260922130000_nutrition_log_batch_idempotency.sql', import.meta.url),
  ),
  'utf8',
);
const atomicMigration = readFileSync(
  fileURLToPath(
    new URL('../../supabase/migrations/20260923135620_nutrition_log_batch_atomicity.sql', import.meta.url),
  ),
  'utf8',
);
const route = readFileSync(
  fileURLToPath(new URL('../src/routes/nutrition.ts', import.meta.url)),
  'utf8',
);

describe('nutrition batch idempotency contract', () => {
  it('uses a per-user key with a request hash and terminal response', () => {
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain('request_hash text not null');
    expect(migration).toContain("status text not null default 'pending'");
    expect(migration).toContain('response jsonb');
  });

  it('reserves before inserting and replays completed requests', () => {
    expect(route.indexOf('NutritionBatchIdempotency.reserve')).toBeGreaterThan(-1);
    expect(route.indexOf('NutritionBatchIdempotency.reserve')).toBeLessThan(
      route.indexOf('FoodLogs.createBatchIdempotent'),
    );
    expect(route).toContain("reservation.record.status === 'completed'");
    expect(route).not.toContain('NutritionBatchIdempotency.fail');
  });

  it('commits inserted logs, skip cleanup, and the replay receipt together', () => {
    expect(atomicMigration).toContain('create or replace function public.create_nutrition_log_batch_atomic');
    expect(atomicMigration).toContain('insert into public.food_logs');
    expect(atomicMigration).toContain('delete from public.nutrition_daily_meal_states');
    expect(atomicMigration).toContain("set status = 'completed', response = v_response");
    expect(atomicMigration).toContain('for update');
  });

  it('repeats a meal through the same durable atomic batch receipt', () => {
    const start = route.indexOf("nutritionRouter.post('/logs/repeat-meal'");
    const end = route.indexOf("nutritionRouter.get('/weight'", start);
    const repeatRoute = route.slice(start, end);
    expect(repeatRoute).toContain('source_log_ids');
    expect(repeatRoute).toContain('NutritionBatchIdempotency.reserve');
    expect(repeatRoute.indexOf('NutritionBatchIdempotency.reserve')).toBeLessThan(
      repeatRoute.indexOf('FoodLogs.createBatchIdempotent'),
    );
    expect(repeatRoute).toContain('reservation.record.status === \'completed\'');
    expect(repeatRoute).toContain("typeof rawIdempotency !== 'string'");
  });

  it('opens the editor from meal items and keeps Registrar as a direct action', () => {
    const component = readFileSync(
      fileURLToPath(new URL('../../client/src/features/nutrition/NutritionRecommendedPlan.tsx', import.meta.url)),
      'utf8',
    );
    const composer = readFileSync(
      fileURLToPath(new URL('../../client/src/features/nutrition/NutritionMealComposer.tsx', import.meta.url)),
      'utf8',
    );
    expect(component).toContain('items.length !== resolved.length');
    expect(component).toContain('const openEditor = async (meal: MealPlanSuggestion)');
    expect(component).toContain('setEditLines(lines)');
    expect(component).toContain('setEditingMeal(key)');
    expect(component).toContain('onClick={() => { playClick(); void openEditor(meal); }}');
    expect(component).toContain('Revise os alimentos sem correspondência tocando neles antes de registrar.');
    expect(component).toContain("typeof quantity !== 'number'");
    expect(component).toContain('!Number.isFinite(quantity)');
    expect(component).toContain('quantity <= 0');
    const registerStart = component.indexOf('const registerMeal = async (meal: MealPlanSuggestion)');
    const registerEnd = component.indexOf('const cancelRegistration = async', registerStart);
    expect(component.slice(registerStart, registerEnd)).not.toContain('setEditingMeal');
    expect(composer).toContain('lines.some((line) => line.needs_quantity_review)');
    expect(component).not.toContain('Resolva todos os alimentos antes de registrar a refeição.');
  });
});
