import { describe, expect, it } from 'vitest';
import {
  MAX_ACCOUNT_LEVEL,
  spendableXpForShop,
  xpFloorForLevel,
  xpLevelFromTotal,
  xpProgressFromTotal,
  xpRequiredForNextLevel,
} from '../../shared/types/xp-level.js';

describe('xp-level', () => {
  it.each([
    [1, 100],
    [2, 150],
    [3, 200],
    [9, 500],
    [10, 550],
    [11, 650],
    [12, 750],
  ])('xpRequiredForNextLevel(%i) === %i', (level, expected) => {
    expect(xpRequiredForNextLevel(level)).toBe(expected);
  });

  it('accumulates total xp into the correct level', () => {
    let total = 0;
    for (let level = 1; level < 12; level += 1) total += xpRequiredForNextLevel(level);
    expect(xpLevelFromTotal(total)).toBe(12);
  });

  it.each([1, 9, 10, 24, 25, 49, 50, 99, 100, 149, 150, 199, 200, 249, 250])(
    'resolves the exact XP floor for level %i without changing the v1 curve',
    (level) => {
      const floor = xpFloorForLevel(level);
      expect(xpLevelFromTotal(floor)).toBe(level);
      expect(xpProgressFromTotal(floor).xpInLevel).toBe(0);
    },
  );

  it('caps visual level at 250 while preserving lifetime XP', () => {
    const floor = xpFloorForLevel(MAX_ACCOUNT_LEVEL);
    const lifetimeXp = floor + 987_654;
    const progress = xpProgressFromTotal(lifetimeXp);

    expect(xpLevelFromTotal(lifetimeXp)).toBe(MAX_ACCOUNT_LEVEL);
    expect(progress).toEqual({
      level: MAX_ACCOUNT_LEVEL,
      xpInLevel: 987_654,
      xpToNext: 0,
      isMaxLevel: true,
    });
  });

  it('only exposes XP above the level-250 floor as spendable', () => {
    const floor = xpFloorForLevel(MAX_ACCOUNT_LEVEL);
    expect(spendableXpForShop(floor)).toBe(0);
    expect(spendableXpForShop(floor + 999)).toBe(999);
    expect(xpLevelFromTotal(floor + 999 - spendableXpForShop(floor + 999))).toBe(250);
  });
});
