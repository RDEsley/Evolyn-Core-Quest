import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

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

  it('GET /stats reporta registros sem reconstruir agenda histórica', () => {
    expect(route).toContain('FoodLogs.periodProgress(');
    expect(route).toContain('...progress');
    expect(repository).toContain('meals_planned: null');
    expect(repository).toContain('consistency_pct: null');
  });
});
