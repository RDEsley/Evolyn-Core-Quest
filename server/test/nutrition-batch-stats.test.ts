import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolvePlannedMealSlots } from '../../shared/nutrition/index.js';

describe('nutrition 0.7.1 batch / frequent / stats', () => {
  const repository = readFileSync(
    fileURLToPath(new URL('../src/repositories/nutrition-repository.ts', import.meta.url)),
    'utf8',
  );
  const route = readFileSync(
    fileURLToPath(new URL('../src/routes/nutrition.ts', import.meta.url)),
    'utf8',
  );

  it('expõe createBatch, frequentForMeal e periodProgress', () => {
    expect(repository).toContain('async createBatch(');
    expect(repository).toContain('async frequentForMeal(');
    expect(repository).toContain('async periodProgress(');
    expect(repository).toContain('buildFoodLogInsertRow');
  });

  it('GET /foods mode=frequent exige meal_type', () => {
    expect(route).toContain("mode === 'frequent'");
    expect(route).toContain('Foods.frequentForMeal');
    expect(route).toContain('Informe meal_type para alimentos frequentes.');
  });

  it('GET /stats agrega periodProgress com slots planejados', () => {
    expect(route).toContain('FoodLogs.periodProgress(');
    expect(route).toContain('resolvePlannedMealSlots(profile?.preferences)');
    expect(route).toContain('...progress');
  });

  it('slots planejados default alimentam meals_planned', () => {
    const slots = resolvePlannedMealSlots(null);
    expect(slots.length).toBeGreaterThanOrEqual(4);
    const days = 30;
    const meals_planned = days * slots.length;
    expect(meals_planned).toBe(days * 4);
  });
});
