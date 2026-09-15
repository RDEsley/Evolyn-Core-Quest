import { describe, expect, it } from 'vitest';
import { resolveRecommendedWaterGoalMl } from '@shared/myplant';

describe('MyPlant recommended water goal', () => {
  it('uses the safe fallback while Nutrition biometrics are incomplete', () => {
    expect(resolveRecommendedWaterGoalMl({ peso_kg: 70 })).toEqual({
      amountMl: 2_000,
      personalized: false,
    });
  });

  it('rounds a complete adult estimate to a practical 50 ml step', () => {
    expect(resolveRecommendedWaterGoalMl({ idade: 30, altura_cm: 175, peso_kg: 73 })).toEqual({
      amountMl: 2_550,
      personalized: true,
    });
  });

  it('uses a lower per-kilo reference for older age ranges', () => {
    expect(resolveRecommendedWaterGoalMl({ idade: 70, altura_cm: 165, peso_kg: 80 }).amountMl).toBe(2_000);
  });
});
