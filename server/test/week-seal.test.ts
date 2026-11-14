import { describe, expect, it } from 'vitest';
import { nextWeekSeal, weekSeal } from '../../shared/streak/week-seal.js';

describe('weekSeal', () => {
  it('follows the weekly goal: bronze at the goal, silver two days later, gold with seven', () => {
    expect(weekSeal(2, 3)).toBeNull();
    expect(weekSeal(3, 3)).toBe('bronze');
    expect(weekSeal(4, 3)).toBe('bronze');
    expect(weekSeal(5, 3)).toBe('prata');
    expect(weekSeal(7, 3)).toBe('ouro');
  });

  it('keeps silver reachable when the goal is high', () => {
    expect(weekSeal(6, 6)).toBe('bronze');
    expect(weekSeal(7, 6)).toBe('ouro');
    expect(weekSeal(7, 7)).toBe('ouro');
  });

  it('says what is missing for the next seal', () => {
    expect(nextWeekSeal(1, 3)).toEqual({ seal: 'bronze', missing: 2 });
    expect(nextWeekSeal(3, 3)).toEqual({ seal: 'prata', missing: 2 });
    expect(nextWeekSeal(6, 3)).toEqual({ seal: 'ouro', missing: 1 });
    expect(nextWeekSeal(7, 3)).toBeNull();
  });
});
