import { describe, expect, it } from 'vitest';
import type { NutritionMealReminder } from '@shared/nutrition';
import { findNextPendingMeal } from './nutrition-utils';

const reminders: NutritionMealReminder[] = [
  { meal_type: 'breakfast', label: 'Café da manhã', time: '08:00', weekdays: [1, 2, 3, 4, 5], enabled: true },
  { meal_type: 'lunch', label: 'Almoço', time: '12:00', weekdays: [1, 2, 3, 4, 5], enabled: true },
];

describe('findNextPendingMeal', () => {
  const now = new Date('2026-09-30T13:00:00.000Z'); // 10:00 em São Paulo

  it('moves past a meal already registered and picks the next unregistered meal', () => {
    const day = { meals: [{ meal_type: 'breakfast' as const, logs: [{}] }] };
    expect(findNextPendingMeal(reminders, day, [], now)?.meal_type).toBe('lunch');
  });

  it('skips meals marked as skipped and returns null when every meal is settled', () => {
    expect(findNextPendingMeal(reminders, { meals: [] }, ['breakfast'], now)?.meal_type).toBe('lunch');
    expect(findNextPendingMeal(reminders, { meals: [] }, ['breakfast', 'lunch'], now)).toBeNull();
  });
});
